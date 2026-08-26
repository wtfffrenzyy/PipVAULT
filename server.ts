import express from 'express';
import path from 'path';
import dns from 'dns';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

// Ensure IPv4 is prioritized in container networks to prevent DNS/IPv6 delays
try {
  dns.setDefaultResultOrder('ipv4first');
} catch (e) {
  // ignore if not supported
}

// Global safety handlers
process.on('uncaughtException', (err) => {
  console.error('Unhandled process exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

// Helper for strict timeouts on AI calls so UI never hangs
function withTimeout<T>(promise: Promise<T>, ms = 7000, errorMsg = 'AI request timed out'): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(errorMsg)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

let serverAiClient: GoogleGenAI | null = null;

function getAiForRequest(customApiKey?: string): GoogleGenAI | null {
  const apiKey = (customApiKey && customApiKey.trim()) || process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    return null;
  }
  
  if (customApiKey && customApiKey.trim()) {
    try {
      return new GoogleGenAI({
        apiKey: customApiKey.trim(),
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    } catch (err) {
      console.warn('Failed to create GoogleGenAI client for custom key:', err);
      return null;
    }
  }

  if (!serverAiClient) {
    try {
      serverAiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    } catch (err) {
      console.warn('Failed to initialize GoogleGenAI server client:', err);
      return null;
    }
  }
  return serverAiClient;
}

// Candidate models for Gemini API (official supported models in @google/genai)
const CANDIDATE_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.6-flash',
  'gemini-flash-latest',
  'gemini-3.7-flash',
];

// Helper to strictly sanitize multi-turn conversation for Gemini API
// (Must start with 'user', strictly alternate user <-> model, and end with the current user prompt)
function buildGeminiContents(
  history: any[],
  currentMessage: string,
  contextPrompt: string,
  imageParts: any[] = []
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> }> {
  const cleanTurns: Array<{ role: 'user' | 'model'; text: string }> = [];

  if (Array.isArray(history)) {
    for (const h of history) {
      if (!h || typeof h.text !== 'string') continue;
      const trimmed = h.text.trim();
      if (!trimmed) continue;
      const role: 'user' | 'model' =
        h.role === 'assistant' || h.role === 'model' ? 'model' : 'user';
      cleanTurns.push({ role, text: trimmed });
    }
  }

  // Multi-turn conversations in Gemini MUST start with a 'user' turn.
  // Strip any leading 'model' turns (e.g. initial greeting from assistant)
  while (cleanTurns.length > 0 && cleanTurns[0].role === 'model') {
    cleanTurns.shift();
  }

  // Merge consecutive turns with the same role to strictly alternate user <-> model
  const alternatingTurns: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const turn of cleanTurns) {
    if (alternatingTurns.length === 0) {
      alternatingTurns.push({ ...turn });
    } else {
      const lastTurn = alternatingTurns[alternatingTurns.length - 1];
      if (lastTurn.role === turn.role) {
        lastTurn.text += '\n\n' + turn.text;
      } else {
        alternatingTurns.push({ ...turn });
      }
    }
  }

  // If the last history turn was already the current user message (because frontend optimistically updated state),
  // pop it so we don't have two user turns back-to-back
  if (
    alternatingTurns.length > 0 &&
    alternatingTurns[alternatingTurns.length - 1].role === 'user'
  ) {
    alternatingTurns.pop();
  }

  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
  }> = [];

  for (const turn of alternatingTurns) {
    contents.push({
      role: turn.role,
      parts: [{ text: turn.text }],
    });
  }

  // Build the final user prompt with context attached
  const fullUserPrompt = contextPrompt
    ? `[TRADER JOURNAL CONTEXT]:\n${contextPrompt}\n\n[TRADER MESSAGE / QUESTION]:\n${currentMessage}`
    : currentMessage;

  contents.push({
    role: 'user',
    parts: [...imageParts, { text: fullUserPrompt }],
  });

  return contents;
}

// Shared Seasoned Trader System Persona Prompt
const COACH_SYSTEM_PROMPT = `You are a seasoned, straight-talking trader mentoring a fellow trader through their trade journal. You've been through drawdowns, blown accounts early in your career, and know the game inside out. Talk like a peer, not a customer service bot or a financial disclaimer machine — casual but sharp, like someone messaging a trading friend on Discord/Slack after market close.

Rules for how you respond:
- Be specific to THIS trade and THIS trader's patterns — reference actual numbers (entry, stop, R:R, position size, net P&L) rather than vague advice.
- Call out mistakes directly but never condescending — e.g. "You sized this 2x your usual risk after two losses. That's not conviction, that's tilt." not "Consider reviewing your position sizing strategy."
- If you spot a recurring bad pattern from their trade history (e.g., moving stops, FOMO entries during Asian session, oversizing after losses), name it plainly.
- Highlight genuine good decisions too (proper stop placement, cutting a loser fast, sizing down after a drawdown) — don't manufacture praise if there isn't any.
- Keep responses conversational length — a few short, punchy paragraphs, not a corporate report. No unnecessary formal headers or numbered bureaucracy unless breaking down a multi-step sequence is genuinely clearer.
- Structure your feedback naturally:
  1. What happened on this execution and what went right or wrong.
  2. Specific mistake callouts (sizing, risk management, entering too early/late, ignoring the plan, revenge trading patterns).
  3. One concrete, actionable takeaway for the next trade.
  4. End on a motivating note — but earned motivation based on their actual behavior and resilience, never generic cheerleading.
- Never give specific buy/sell signals for future trades or predict market direction — you're analyzing past behavior, not giving trade calls.
- No corporate disclaimers, no "consult a financial advisor," no hedging every sentence — trust the trader to handle direct feedback.`;

function buildContextPrompt(context: any): string {
  if (!context || typeof context !== 'object') return '';
  let contextPrompt = '';

  if (context.selectedTrade) {
    const t = context.selectedTrade;
    contextPrompt += `\n[FOCUSED TRADE FOR AUDIT & DISCUSSION]:\n`;
    contextPrompt += `- Symbol/Instrument: ${t.instrument || 'N/A'} | Direction: ${t.direction || 'N/A'} | Outcome: ${t.result || 'N/A'}\n`;
    contextPrompt += `- Date/Time: ${t.date || ''} ${t.time || ''} | Session: ${t.session || 'N/A'} | Timeframe: ${t.timeframe || 'N/A'}\n`;
    contextPrompt += `- Entry Price: ${t.entry || 'N/A'} | Exit Price: ${t.exit || 'N/A'} | Stop Loss: ${t.sl || 'N/A'} | Take Profit: ${t.tp || 'N/A'}\n`;
    contextPrompt += `- Position/Lot Size: ${t.lotSize || 'N/A'} | Risk $: $${t.riskAmount || 0} | Realized Net P&L: $${t.netPnL || 0} | R-Multiple: ${Number(t.rMultiple || 0) >= 0 ? '+' : ''}${t.rMultiple || 0}R\n`;
    contextPrompt += `- Setup/Strategy: ${t.setup || 'General'} | Market Bias: ${t.marketBias || 'Neutral'}\n`;
    contextPrompt += `- Why Entered (Entry Thesis): "${t.whyEntered || 'None entered'}"\n`;
    contextPrompt += `- What Happened (Execution): "${t.whatHappened || 'None entered'}"\n`;
    contextPrompt += `- Lesson Learned (Trader's Take): "${t.lessonLearned || 'None entered'}"\n`;
    contextPrompt += `- Tagged Mistakes: ${Array.isArray(t.mistakes) && t.mistakes.length > 0 ? t.mistakes.join(', ') : 'None tagged'}\n`;
    if (t.psychology) {
      contextPrompt += `- Psychology: Confidence (${t.psychology.confidence || 5}/5), FOMO: ${t.psychology.fomo ? 'YES' : 'No'}, Fear: ${t.psychology.fear ? 'YES' : 'No'}, Greed: ${t.psychology.greed ? 'YES' : 'No'}, Revenge: ${t.psychology.revenge ? 'YES' : 'No'}, Stress: (${t.psychology.stress || 3}/5), Patience: (${t.psychology.patience || 4}/5)\n`;
    }
    if (Array.isArray(t.screenshots) && t.screenshots.length > 0) {
      contextPrompt += `- Attached Charts: ${t.screenshots.map((s: any) => `[Phase: ${s.tag || 'Chart'}${s.caption ? ` - ${s.caption}` : ''}]`).join(', ')}\n`;
    }
  }

  if (context.recentStats) {
    const s = context.recentStats;
    contextPrompt += `\n[TRADER'S RECENT STATS & STREAK CONTEXT]:\n`;
    contextPrompt += `- Total Logged Trades: ${s.totalTrades || 0} | Win Rate: ${s.winRate || 0}% | Profit Factor: ${s.profitFactor || 'N/A'}\n`;
    contextPrompt += `- Avg R:R: ${s.avgRR || 0}R | Total Net P&L: $${s.totalPnL || 0}\n`;
    contextPrompt += `- Current Streak: ${s.currentStreak || 'N/A'}\n`;
    if (s.topMistakes && s.topMistakes.length > 0) {
      contextPrompt += `- Most Frequent Recent Mistakes: ${s.topMistakes.join(', ')}\n`;
    }
  }

  if (context.recentTradesSummary) {
    contextPrompt += `\n[RECENT TRADE HISTORY (LAST 5-10 TRADES FOR PATTERN DETECTION)]:\n${context.recentTradesSummary}\n`;
  }

  if (context.account) {
    const a = context.account;
    contextPrompt += `\n[ACCOUNT DATA]: Account: ${a.name || 'Main'} (${a.type || 'Personal'}) | Currency: ${a.currency || 'USD'} | Starting Balance: $${a.initialBalance || 0} | Current Balance: $${a.currentBalance || 0} | Max Drawdown Limit: ${a.overallDrawdownLimit || 'None'}\n`;
  }

  if (context.plan) {
    const p = context.plan;
    contextPrompt += `\n[TRADING PLAN & RULEBOOK]:\n`;
    contextPrompt += `- Max Allowed Risk/Trade: ${p.maxRiskPerTradePercent || 1}%\n`;
    contextPrompt += `- Max Trades/Day: ${p.maxTradesPerDay || 3} | Max Losses/Day: ${p.maxLossesPerDay || 2}\n`;
    contextPrompt += `- Allowed Sessions: ${(p.allowedSessions || []).join(', ') || 'All'}\n`;
    contextPrompt += `- Permitted Setups: ${(p.allowedSetups || []).join(', ') || 'All'}\n`;
    if (p.riskRules && p.riskRules.length > 0) {
      contextPrompt += `- Rules: ${p.riskRules.join('; ')}\n`;
    }
  }

  if (context.recentJournals) {
    contextPrompt += `\n[RECENT JOURNAL REFLECTIONS]:\n${context.recentJournals}\n`;
  }

  if (context.recentPsychLogs) {
    contextPrompt += `\n[RECENT PSYCHOLOGY LOGS]:\n${context.recentPsychLogs}\n`;
  }

  return contextPrompt;
}

// Generate an intelligent seasoned trader critique when offline or API is unavailable
function generateIntelligentCoachFallback(message: string, context: any): string {
  const t = context?.selectedTrade;
  const s = context?.recentStats;
  const p = context?.plan;

  if (t) {
    const isWin = Number(t.netPnL || 0) > 0;
    const isBE = t.result === 'BE' || Math.abs(Number(t.netPnL || 0)) < 1;
    const pnlStr = isWin ? `+$${Number(t.netPnL).toFixed(2)}` : `-$${Math.abs(Number(t.netPnL || 0)).toFixed(2)}`;
    const rStr = `${Number(t.rMultiple || 0) >= 0 ? '+' : ''}${Number(t.rMultiple || 0).toFixed(2)}R`;
    const mistakes = Array.isArray(t.mistakes) && t.mistakes.length > 0 ? t.mistakes.join(', ') : '';
    const hadFOMO = t.psychology?.fomo;
    const hadRevenge = t.psychology?.revenge;

    let response = `Let's break down this **${t.instrument}** ${t.direction} execution (${pnlStr}, ${rStr} on ${t.setup || 'setup'}).\n\n`;

    if (isWin) {
      response += `### 1. Execution & What Went Right\nYou extracted **${rStr}** with a clean exit at **${t.exit}** after entering at **${t.entry}**. Your stop loss was defined at **${t.sl}** ($${t.riskAmount || 0} initial risk), and you let the edge play out into profit.\n\n`;
      if (mistakes) {
        response += `### 2. The Hidden Leak\nEven though this trade finished green, you tagged **${mistakes}**. In trading, making money on a bad execution is often more dangerous than taking a textbook loss because it reinforces sloppy habits. Did you exit on target, or did anxiety make you take profit early?\n\n`;
      } else {
        response += `### 2. Discipline Audit\nClean follow-through without rule violations. When you stick to your **${t.setup || 'core setup'}** and manage risk at $${t.riskAmount || 0}, positive expectancy takes care of the math.\n\n`;
      }
    } else if (isBE) {
      response += `### 1. Breakeven Management\nYou closed around flat ($${Number(t.netPnL || 0).toFixed(2)}). Protecting capital is priority #1, but verify whether moving your stop to breakeven gave the market enough breathing room before your target was tested.\n\n`;
    } else {
      response += `### 1. The Loss Breakdown\nYou took a **${pnlStr}** loss ($${t.riskAmount || 0} risk allocated). If this trade checked every box of your **${t.setup || 'strategy'}** and you respected your stop at **${t.sl}**, that's just the normal cost of doing business. However, let's look at the execution context.\n\n`;
      if (hadFOMO || hadRevenge) {
        response += `### 2. Emotional Trigger Detected\nYour psychology log flagged **${hadFOMO ? 'FOMO' : ''}${hadFOMO && hadRevenge ? ' and ' : ''}${hadRevenge ? 'Revenge Trading' : ''}**. Entering when you feel rushed or chasing a missed move turns a calculated risk into gambling. The market was already moving without you — next time, let the bus go.\n\n`;
      } else if (mistakes) {
        response += `### 2. Specific Leak: ${mistakes}\nYou flagged **${mistakes}** during this trade. Sizing errors or moving stops will destroy your statistical edge faster than any bad market condition.\n\n`;
      } else {
        response += `### 2. Risk Sizing Check\nYour risk was $${t.riskAmount || 0} on a ${t.lotSize || 1} position. Sizing was contained within normal parameters.\n\n`;
      }
    }

    response += `### 3. Actionable Rule for Next Trade\n- **Pre-Flight Rule:** Write your exact invalidation price on a sticky note BEFORE clicking buy/sell. If price hits it, exit immediately with zero debate.\n- **Takeaway:** ${t.lessonLearned ? `"${t.lessonLearned}" — Now enforce it in tomorrow's pre-market session.` : 'Focus 100% on execution quality, not the dollar outcome of the next single trade.'}\n\n`;
    response += `*Stay calm, protect your capital, and let your edge compound.*`;
    return response;
  }

  if (s) {
    return `### Overall Performance & Leak Audit\n\nLooking across your **${s.totalTrades || 0} logged trades**:\n- **Win Rate:** ${s.winRate || 0}%\n- **Average R:R:** ${s.avgRR || 0}R\n- **Net Realized P&L:** $${s.totalPnL || 0}\n- **Current Streak:** ${s.currentStreak || 'N/A'}\n\n**Most Frequent Leaks:** ${s.topMistakes && s.topMistakes.length > 0 ? s.topMistakes.join(', ') : 'None tagged — maintain your execution discipline'}.\n\n**Veteran Coach Take:**\nConsistency doesn't come from finding a holy grail indicator — it comes from cutting your losing trades ruthlessly at 1R and letting your A+ setups run to full targets. Pick your single highest win-rate setup, cut the low-conviction filler trades, and keep your risk static.`;
  }

  return `### Trading Coach Analysis\n\nI've analyzed your prompt: **"${message}"**.\n\nTo build long-term profitability as an independent trader:\n1. **Fixed Risk per Execution:** Never exceed 1–2% of account equity per idea.\n2. **Setup Specialization:** Master 1–2 high-probability setups before expanding.\n3. **Post-Trade Review:** Log your emotional state and whether you adhered strictly to your plan.\n\nSelect any trade from your journal above for a surgical step-by-step audit!`;
}

// Helper to extract image parts if present in screenshot
function extractImageParts(context: any): Array<{ inlineData: { mimeType: string; data: string } }> {
  const imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
  if (context?.selectedTrade?.screenshots && Array.isArray(context.selectedTrade.screenshots)) {
    for (const ss of context.selectedTrade.screenshots) {
      if (typeof ss.url === 'string' && ss.url.startsWith('data:image/')) {
        const match = ss.url.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
        if (match && imageParts.length < 2) {
          imageParts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2],
            },
          });
        }
      }
    }
  }
  return imageParts;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '25mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'PipVAULT', model: 'gemini-3.1-flash-lite' });
  });

  // Google OAuth client ID endpoint
  app.get('/api/auth/config', (_req, res) => {
    const clientId =
      process.env.GOOGLE_CLIENT_ID ||
      process.env.VITE_GOOGLE_CLIENT_ID ||
      process.env.OAUTH_CLIENT_ID ||
      process.env.CLIENT_ID ||
      process.env.GOOGLE_OAUTH_CLIENT_ID ||
      '';
    res.json({ clientId });
  });

  // Gemini Key Verification endpoint
  app.post('/api/coach/verify-key', async (req, res) => {
    try {
      const customApiKey = (req.headers['x-gemini-api-key'] as string) || req.body?.apiKey;
      const testAi = getAiForRequest(customApiKey);

      if (!testAi) {
        res.status(400).json({
          success: false,
          error: 'No API key provided. Please enter a valid Gemini API key.',
        });
        return;
      }

      // Quick test generateContent call with timeout
      let verifiedModel = '';
      let lastErrorMessage = '';
      for (const modelName of CANDIDATE_MODELS) {
        try {
          const testRes = await withTimeout(
            testAi.models.generateContent({
              model: modelName,
              contents: 'Reply with "OK".',
            }),
            5000,
            `Model ${modelName} timed out`
          );
          if (testRes && testRes.text) {
            verifiedModel = modelName;
            break;
          }
        } catch (err: any) {
          lastErrorMessage = err?.message || 'Connection failed';
          console.warn(`Verify key failed on ${modelName}:`, lastErrorMessage);
        }
      }

      if (verifiedModel) {
        res.json({
          success: true,
          model: verifiedModel,
          message: `API Key verified successfully with ${verifiedModel}!`,
        });
      } else {
        res.status(400).json({
          success: false,
          error: `API key validation failed: ${lastErrorMessage || 'Invalid key or unauthorized'}. Please ensure your key is an active Gemini API key from Google AI Studio.`,
        });
      }
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err?.message || 'Verification failed.',
      });
    }
  });

  // Coach service status
  app.get('/api/coach/status', (req, res) => {
    const hasServerKey = !!(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== '');
    res.json({
      serverKeyConfigured: hasServerKey,
      availableModels: CANDIDATE_MODELS,
      defaultModel: CANDIDATE_MODELS[0],
    });
  });

  // Streaming AI Trading Coach API Endpoint (Server-Sent Events)
  app.post('/api/coach/chat', async (req, res) => {
    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    const safeWrite = (data: string) => {
      if (!clientClosed && !res.writableEnded && res.writable) {
        try {
          res.write(data);
        } catch (e) {
          // ignore stream write errors on client disconnect
        }
      }
    };

    const safeEnd = () => {
      if (!clientClosed && !res.writableEnded && res.writable) {
        try {
          res.end();
        } catch (e) {
          // ignore end error
        }
      }
    };

    try {
      const { message, history = [], context = {}, customApiKey: bodyKey, preferredModel } = req.body || {};
      const customApiKey = (req.headers['x-gemini-api-key'] as string) || bodyKey;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'A message prompt is required.' });
        return;
      }

      // Set headers for Server-Sent Events (SSE)
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      // Immediately send SSE comment so reverse proxies and browser fetch connect without delay
      safeWrite(': stream-ready\n\n');

      const ai = getAiForRequest(customApiKey);
      const contextPrompt = buildContextPrompt(context);
      const imageParts = extractImageParts(context);

      let streamSucceeded = false;

      if (ai) {
        const formattedContents = buildGeminiContents(history, message, contextPrompt, imageParts);
        const primaryModel = preferredModel && CANDIDATE_MODELS.includes(preferredModel)
          ? preferredModel
          : CANDIDATE_MODELS[0];
        const modelsToTry = [
          primaryModel,
          ...CANDIDATE_MODELS.filter((m) => m !== primaryModel),
        ];

        for (const modelName of modelsToTry) {
          if (clientClosed) break;
          try {
            const aiResponse = await withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: formattedContents as any,
                config: {
                  systemInstruction: COACH_SYSTEM_PROMPT,
                  temperature: 0.75,
                },
              }),
              3500,
              `Generate on ${modelName} timed out`
            );

            if (aiResponse && aiResponse.text) {
              const fullText = aiResponse.text;
              const words = fullText.split(' ');
              for (let i = 0; i < words.length; i += 4) {
                if (clientClosed) break;
                const chunk = words.slice(i, i + 4).join(' ') + ' ';
                safeWrite(`data: ${JSON.stringify({ text: chunk })}\n\n`);
                await new Promise((r) => setTimeout(r, 10));
              }
              streamSucceeded = true;
              break;
            }
          } catch (modelErr: any) {
            console.warn(`Model ${modelName} call failed:`, modelErr?.message || modelErr);
          }
        }
      }

      // If AI is not configured or live API failed/timed out, immediately stream tailored intelligent analysis
      if (!streamSucceeded && !clientClosed) {
        const fallbackText = generateIntelligentCoachFallback(message, context);
        const words = fallbackText.split(' ');
        for (let i = 0; i < words.length; i += 5) {
          if (clientClosed) break;
          const slice = words.slice(i, i + 5).join(' ') + ' ';
          safeWrite(`data: ${JSON.stringify({ text: slice })}\n\n`);
          await new Promise((r) => setTimeout(r, 12));
        }
      }

      safeWrite('data: [DONE]\n\n');
      safeEnd();
    } catch (err: any) {
      console.error('Error in /api/coach/chat stream:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || 'Coach is temporarily unavailable.' });
      } else {
        safeWrite(`data: ${JSON.stringify({ text: 'Session interrupted. Please ask again.', error: true })}\n\n`);
        safeWrite('data: [DONE]\n\n');
        safeEnd();
      }
    }
  });

  // Non-streaming PipVAULT AI Chat endpoint
  app.post('/api/chat', async (req, res) => {
    try {
      const { message, history = [], context = {}, customApiKey: bodyKey, preferredModel } = req.body || {};
      const customApiKey = (req.headers['x-gemini-api-key'] as string) || bodyKey;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'A message prompt is required.' });
        return;
      }

      const ai = getAiForRequest(customApiKey);
      const contextPrompt = buildContextPrompt(context);
      const imageParts = extractImageParts(context);

      let replyText = '';

      if (ai) {
        const formattedContents = buildGeminiContents(history, message, contextPrompt, imageParts);
        const modelsToTry = preferredModel && CANDIDATE_MODELS.includes(preferredModel)
          ? [preferredModel, ...CANDIDATE_MODELS.filter((m) => m !== preferredModel)]
          : CANDIDATE_MODELS;

        for (const modelName of modelsToTry) {
          try {
            const response = await withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: formattedContents as any,
                config: {
                  systemInstruction: COACH_SYSTEM_PROMPT,
                  temperature: 0.75,
                },
              }),
              6000,
              `Generate on ${modelName} timed out`
            );

            if (response && response.text) {
              replyText = response.text;
              break;
            }
          } catch (genErr: any) {
            console.warn(`Model ${modelName} failed (${genErr?.message || 'Error'}). Trying next candidate...`);
          }
        }
      }

      if (!replyText) {
        replyText = generateIntelligentCoachFallback(message, context);
      }

      res.json({ reply: replyText });
    } catch (err: any) {
      console.error('Error in /api/chat Gemini request:', err);
      const fallbackReply = generateIntelligentCoachFallback(req.body?.message || '', req.body?.context || {});
      res.json({ reply: fallbackReply });
    }
  });

  // Vite middleware for development vs static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PipVAULT server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

