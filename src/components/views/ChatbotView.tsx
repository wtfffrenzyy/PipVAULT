import React, { useState, useRef, useEffect } from 'react';
import Markdown from 'react-markdown';
import {
  Sparkles,
  Send,
  Trash2,
  Copy,
  Check,
  Bot,
  User,
  AlertTriangle,
  Flame,
  ShieldCheck,
  TrendingUp,
  Target,
  Brain,
  Layers,
  ChevronDown,
  X,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { Trade, Account, TradingPlan, JournalEntry, PsychologyLog, ChatMessage } from '../../types';
import { geminiKeyService } from '../../services/geminiKey';

interface ChatbotViewProps {
  trades: Trade[];
  activeAccount?: Account;
  account?: Account;
  tradingPlan?: TradingPlan;
  plan?: TradingPlan;
  journalEntries?: JournalEntry[];
  journals?: JournalEntry[];
  psychologyLogs?: PsychologyLog[];
  psychLogs?: PsychologyLog[];
  selectedTradeForAudit?: Trade | null;
  initialSelectedTrade?: Trade | null;
  onClearSelectedTrade?: () => void;
  onSelectTradeForAudit?: (trade: Trade | null) => void;
}

const DEFAULT_WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome-msg',
  role: 'assistant',
  content: `**Welcome to PipVAULT AI — Your Veteran Trading Coach & Mistake Auditor.**

I have live access to your journal data, execution parameters, and trading plan. As a seasoned trader, I'll give you straight-talking analysis without corporate fluff:
- 🚨 **Trade Execution Audit:** Attach any trade to dissect your entry, stop loss placement, R:R, and mental discipline.
- 📊 **Batch Review:** Spot recurring leaks like moving stops, oversized risk, or skipping confirmations across recent sessions.
- 🛡️ **Rule Enforcement:** Check if your executions are strictly aligned with your Trading Plan.
- 🧠 **Psychology & Reset:** Get grounded perspective after tough losses or win streaks to keep your risk disciplined.

*Pick a quick prompt above, attach a trade from your journal, or ask me anything directly.*`,
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
};

export const ChatbotView: React.FC<ChatbotViewProps> = ({
  trades,
  activeAccount,
  account,
  tradingPlan,
  plan,
  journalEntries,
  journals,
  psychologyLogs,
  psychLogs,
  selectedTradeForAudit,
  initialSelectedTrade,
  onClearSelectedTrade,
  onSelectTradeForAudit,
}) => {
  const currentAccount = activeAccount || account || {
    id: 'default',
    name: 'Primary Account',
    accountNumber: 'ACC-01',
    broker: 'Manual / Prop Firm',
    type: 'CFD',
    currency: 'USD',
    initialBalance: 10000,
    currentBalance: 10000,
    status: 'ACTIVE',
    riskPerTradePct: 1,
    createdAt: new Date().toISOString(),
  };

  const currentPlan = tradingPlan || plan || {
    riskPerTradePercentage: 1,
    maxDailyLossAmount: 500,
    maxDrawdownPercentage: 5,
    minRiskRewardRatio: 1.5,
    maxConcurrentTrades: 2,
    allowedSessions: ['LONDON', 'NEW_YORK'],
    tradingStyle: 'DAY_TRADING',
    instruments: ['EURUSD', 'NAS100', 'XAUUSD'],
    checklistRules: ['Check higher timeframe trend', 'Wait for key liquidity sweep', 'Calculate precise lot size'],
    psychologyRules: ['Never revenge trade after loss', 'Step away after 2 consecutive losses'],
    updatedAt: new Date().toISOString(),
  };

  const currentJournals = journalEntries || journals || [];
  const currentPsychLogs = psychologyLogs || psychLogs || [];

  // Local state for attached trade to support internal selection
  const [localSelectedTrade, setLocalSelectedTrade] = useState<Trade | null>(
    selectedTradeForAudit || initialSelectedTrade || null
  );

  useEffect(() => {
    if (selectedTradeForAudit !== undefined) {
      setLocalSelectedTrade(selectedTradeForAudit);
    } else if (initialSelectedTrade !== undefined) {
      setLocalSelectedTrade(initialSelectedTrade);
    }
  }, [selectedTradeForAudit, initialSelectedTrade]);

  const activeTrade = selectedTradeForAudit ?? localSelectedTrade;

  const handleSelectTrade = (trade: Trade | null) => {
    setLocalSelectedTrade(trade);
    if (onSelectTradeForAudit) {
      onSelectTradeForAudit(trade);
    }
  };

  const handleClearTrade = () => {
    setLocalSelectedTrade(null);
    if (onClearSelectedTrade) {
      onClearSelectedTrade();
    } else if (onSelectTradeForAudit) {
      onSelectTradeForAudit(null);
    }
  };
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem('pipvault_chat_history') || localStorage.getItem('surgex_chat_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed.filter((m: ChatMessage) => m && m.content && m.content.trim().length > 0);
          if (cleaned.length > 0) return cleaned;
        }
      } catch (e) {
        // fallback
      }
    }
    return [DEFAULT_WELCOME_MESSAGE];
  });

  const [inputPrompt, setInputPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isTradeSelectorOpen, setIsTradeSelectorOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Persist messages to local storage
  useEffect(() => {
    try {
      localStorage.setItem('pipvault_chat_history', JSON.stringify(messages));
    } catch (e) {
      // ignore
    }
  }, [messages]);

  // Trigger audit if selectedTradeForAudit was passed from another view
  useEffect(() => {
    if (selectedTradeForAudit) {
      // Check if we should suggest an audit
      const tradeNote = `I've attached trade **${selectedTradeForAudit.instrument}** (${selectedTradeForAudit.direction}, ${selectedTradeForAudit.result}, Net: $${selectedTradeForAudit.netPnL.toFixed(2)}) for inspection.`;
      // Don't auto-send, but keep attached
    }
  }, [selectedTradeForAudit]);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClearChat = () => {
    if (window.confirm('Clear all conversation history with PipVAULT AI?')) {
      setMessages([DEFAULT_WELCOME_MESSAGE]);
      localStorage.removeItem('pipvault_chat_history');
      localStorage.removeItem('surgex_chat_history');
    }
  };

  // Compile summarized journal stats to feed into context
  const buildContextPayload = () => {
    const totalTrades = trades.length;
    const wins = trades.filter((t) => t.result === 'WIN').length;
    const losses = trades.filter((t) => t.result === 'LOSS').length;
    const winRate = totalTrades > 0 ? ((wins / totalTrades) * 100).toFixed(1) : '0';
    const totalPnL = trades.reduce((acc, t) => acc + (t.netPnL || 0), 0);
    const winTradesPnL = trades.filter((t) => (t.netPnL || 0) > 0).reduce((acc, t) => acc + t.netPnL, 0);
    const lossTradesPnL = Math.abs(trades.filter((t) => (t.netPnL || 0) < 0).reduce((acc, t) => acc + t.netPnL, 0));
    const profitFactor = lossTradesPnL > 0 ? (winTradesPnL / lossTradesPnL).toFixed(2) : 'N/A';

    // Mistake occurrences
    const mistakeMap: Record<string, number> = {};
    trades.forEach((t) => {
      if (Array.isArray(t.mistakes)) {
        t.mistakes.forEach((m) => {
          mistakeMap[m] = (mistakeMap[m] || 0) + 1;
        });
      }
    });

    const recentTradesFormatted = trades
      .slice(0, 15)
      .map(
        (t) =>
          `[${t.date} ${t.session}] ${t.instrument} ${t.direction} | Result: ${t.result} | PnL: $${t.netPnL} (${t.rMultiple}R) | Setup: ${t.setup} | Mistakes: ${t.mistakes?.join(', ') || 'None'} | Notes: "${t.whyEntered || ''}"`
      )
      .join('\n');

    const recentJournalsFormatted = currentJournals
      .slice(0, 5)
      .map((j) => `[${j.date} ${j.title || 'Review'}] How Traded: "${j.howTraded}" | Learned: "${j.whatLearned}" | Improvements: "${j.improvements}"`)
      .join('\n');

    const recentPsychFormatted = currentPsychLogs
      .slice(0, 5)
      .map((p) => `[${p.date}] Mood: ${p.mood} | Stress: ${p.stressLevel}/5 | Energy: ${p.energyLevel}/5 | Notes: "${p.notes}"`)
      .join('\n');

    const summaryText = `Total Trades: ${totalTrades} (Wins: ${wins}, Losses: ${losses}, Win Rate: ${winRate}%, Profit Factor: ${profitFactor}, Net PnL: $${totalPnL.toFixed(2)})
Top Mistakes: ${Object.entries(mistakeMap)
      .map(([k, v]) => `${k}: ${v}x`)
      .join(', ') || 'None recorded'}
Recent Trades:
${recentTradesFormatted || 'No trades recorded yet.'}`;

    return {
      selectedTrade: activeTrade || null,
      account: currentAccount,
      plan: currentPlan,
      recentTradesSummary: summaryText,
      recentJournals: recentJournalsFormatted || 'No journal reflections yet.',
      recentPsychLogs: recentPsychFormatted || 'No psychology logs yet.',
    };
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = (customPrompt || inputPrompt).trim();
    if (!textToSend || isLoading) return;

    const userMessageId = `msg_${Date.now()}`;
    const newUserMsg: ChatMessage = {
      id: userMessageId,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      selectedTradeId: activeTrade ? activeTrade.id : undefined,
      selectedTradeSummary: activeTrade
        ? `${activeTrade.instrument} ${activeTrade.direction} ($${activeTrade.netPnL.toFixed(2)})`
        : undefined,
    };

    const botMsgId = `msg_bot_${Date.now()}`;
    const initialBotMsg: ChatMessage = {
      id: botMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedHistory = [...messages, newUserMsg];
    setMessages([...updatedHistory, initialBotMsg]);
    setInputPrompt('');
    setIsLoading(true);

    try {
      // Build history for backend
      const historyPayload = updatedHistory.slice(-8).map((m) => ({
        role: m.role,
        text: m.content,
      }));

      const contextPayload = buildContextPayload();

      const response = await fetch('/api/coach/chat', {
        method: 'POST',
        headers: geminiKeyService.getHeaders(),
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
          context: contextPayload,
          preferredModel: geminiKeyService.getPreferredModel(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server responded with status ${response.status}`);
      }

      if (!response.body) {
        throw new Error('ReadableStream not supported.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let accumulatedText = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const trimmed = rawLine.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.replace(/^data:\s*/, '').trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.text) {
              accumulatedText += parsed.text;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === botMsgId ? { ...msg, content: accumulatedText } : msg
                )
              );
            }
          } catch (jsonErr) {
            // ignore parse errors on fragmented chunks
          }
        }
      }

      const finalBotMsg: ChatMessage = {
        id: botMsgId,
        role: 'assistant',
        content: accumulatedText || 'Analysis complete.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) =>
        prev.map((msg) => (msg.id === botMsgId ? finalBotMsg : msg))
      );
    } catch (err: any) {
      console.warn('Streaming chat error, attempting fallback endpoint:', err);

      // Attempt fallback to non-streaming /api/chat
      try {
        const fallbackRes = await fetch('/api/chat', {
          method: 'POST',
          headers: geminiKeyService.getHeaders(),
          body: JSON.stringify({
            message: textToSend,
            history: updatedHistory.slice(-8).map((m) => ({ role: m.role, text: m.content })),
            context: buildContextPayload(),
            preferredModel: geminiKeyService.getPreferredModel(),
          }),
        });

        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          if (fallbackData?.reply) {
            const fallbackBotMsg: ChatMessage = {
              id: botMsgId,
              role: 'assistant',
              content: fallbackData.reply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
            setMessages((prev) =>
              prev.map((msg) => (msg.id === botMsgId ? fallbackBotMsg : msg))
            );
            return;
          }
        }
      } catch (fallbackErr) {
        console.error('Fallback chat error:', fallbackErr);
      }

      const errorMsg: ChatMessage = {
        id: `msg_err_${Date.now()}`,
        role: 'assistant',
        content: `⚠️ **PipVAULT AI Encountered an Issue:**\n${err?.message || 'Unable to connect to Gemini API.'}\n\n*Tip: Ensure your GEMINI_API_KEY is configured in AI Studio Settings > Secrets or configure a custom key in Settings.*`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev.filter((m) => m.id !== botMsgId), errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Quick Prompt Presets
  const QUICK_PROMPTS = [
    {
      title: 'Analyze My Costliest Mistakes',
      icon: AlertTriangle,
      color: 'text-amber-500',
      prompt: 'Analyze all my recorded mistakes across my journal. What is my single most expensive mistake, when does it happen, and give me a strict 3-point rule to eliminate it forever.',
    },
    {
      title: 'Audit Selected Trade',
      icon: Target,
      color: 'text-indigo-500',
      disabled: !activeTrade,
      prompt: activeTrade
        ? `Audit my attached trade on ${activeTrade.instrument} (${activeTrade.direction}, Net: $${activeTrade.netPnL.toFixed(2)}, Setup: ${activeTrade.setup}). Break down why this outcome occurred, evaluate if I followed proper R:R and risk management, and pinpoint every mistake I made.`
        : 'Please select a trade first.',
    },
    {
      title: 'Post-Loss Psychology Reset',
      icon: Flame,
      color: 'text-rose-500',
      prompt: 'I just took a frustrating loss and feel the urge to revenge trade or double my lot size. Give me an elite trader psychological reset to calm my nervous system, protect my capital, and restore peak discipline.',
    },
    {
      title: 'Comprehensive Performance Audit',
      icon: Brain,
      color: 'text-cyan-500',
      prompt: 'Give me a comprehensive audit of my journal metrics: win rate, top performing setups vs underperforming setups, best trading sessions, and areas where I am leaking money.',
    },
    {
      title: 'Trading Plan Rule Check',
      icon: ShieldCheck,
      color: 'text-emerald-500',
      prompt: 'Review my trading plan rules against my recent trades. Am I respecting my maximum risk per trade, allowed sessions, and setup criteria? What violations are occurring?',
    },
  ];

  // Helper to render markdown-style text simply
  const renderMessageContent = (content: string) => {
    // Split by newlines and handle bold/headers
    const lines = content.split('\n');
    return lines.map((line, idx) => {
      // Heading
      if (line.startsWith('### ')) {
        return (
          <h4 key={idx} className="text-sm font-bold text-indigo-400 mt-2 mb-1">
            {line.replace('### ', '')}
          </h4>
        );
      }
      if (line.startsWith('## ') || line.startsWith('# ')) {
        return (
          <h3 key={idx} className="text-base font-black text-slate-100 mt-3 mb-1.5 flex items-center gap-1.5">
            {line.replace(/^#+ /, '')}
          </h3>
        );
      }
      // Bullet points
      if (line.trim().startsWith('- ') || line.trim().startsWith('• ')) {
        const bulletText = line.trim().replace(/^[-•] /, '');
        return (
          <li key={idx} className="ml-4 list-disc text-xs sm:text-sm text-slate-300 dark:text-slate-300 my-0.5 leading-relaxed">
            {formatBold(bulletText)}
          </li>
        );
      }
      // Empty line
      if (!line.trim()) {
        return <div key={idx} className="h-2" />;
      }
      return (
        <p key={idx} className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed my-0.5">
          {formatBold(line)}
        </p>
      );
    });
  };

  const formatBold = (str: string) => {
    const parts = str.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-bold text-slate-950 dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  return (
    <div className="p-3 sm:p-6 space-y-4 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200 min-h-[calc(100vh-100px)] flex flex-col">
      {/* Top Banner & Status */}
      <div className="bg-white dark:bg-[#121622] border border-slate-200 dark:border-[#22283a] rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 shrink-0">
            <Zap className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-1.5">
                Pip<span className="text-emerald-500">VAULT</span> <span className="text-indigo-500">AI</span>
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {geminiKeyService.getPreferredModel().replace(/-/g, ' ').toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Real-Time Mistake Auditor, Journal Analyst & Performance Mindset Coach
            </p>
          </div>
        </div>

        {/* Live Journal Context Stats Badges */}
        <div className="flex items-center flex-wrap gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#181d2c] border border-slate-200 dark:border-[#262d40] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-indigo-500" />
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {trades.length} Trades Synced
            </span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#181d2c] border border-slate-200 dark:border-[#262d40] flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-emerald-500" />
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {currentAccount.name}
            </span>
          </div>
          <button
            onClick={handleClearChat}
            className="p-2 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 rounded-xl hover:bg-slate-100 dark:hover:bg-[#181d2c] transition-colors"
            title="Clear Chat History"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Selected Trade Banner for Deep Inspection (if active) */}
      <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
              <span>Attached Trade for Deep Mistake Audit:</span>
              {activeTrade ? (
                <span className="font-mono bg-indigo-200/60 dark:bg-indigo-900/60 px-2 py-0.5 rounded text-indigo-900 dark:text-indigo-200 font-bold truncate">
                  {activeTrade.instrument} ({activeTrade.direction}) • PnL: ${activeTrade.netPnL.toFixed(2)}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400 italic">None selected</span>
              )}
            </div>
            <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/70 mt-0.5 truncate">
              {activeTrade
                ? `Setup: ${activeTrade.setup} | Mistakes: ${activeTrade.mistakes?.join(', ') || 'None tagged'}`
                : 'Select any trade from your journal to perform a deep surgical review.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {activeTrade ? (
            <>
              <button
                onClick={() =>
                  handleSendMessage(
                    `Audit my selected trade on ${activeTrade.instrument} (${activeTrade.direction}, Result: ${activeTrade.result}, Net: $${activeTrade.netPnL.toFixed(2)}). Dissect all execution mistakes, risk violations, and psychological slips, and give me the surgical fix.`
                  )
                }
                disabled={isLoading}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Run Mistake Audit
              </button>
              <button
                onClick={handleClearTrade}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-[#202738] transition-colors"
                title="Detach Trade"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="relative">
              <button
                onClick={() => setIsTradeSelectorOpen((prev) => !prev)}
                className="px-3 py-1.5 bg-white dark:bg-[#161a26] border border-slate-200 dark:border-[#262d40] text-slate-700 dark:text-slate-200 hover:border-indigo-500 rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5 text-indigo-500" />
                Select Trade from Journal
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isTradeSelectorOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 max-h-60 overflow-y-auto bg-white dark:bg-[#151924] border border-slate-200 dark:border-[#262d40] rounded-xl shadow-2xl z-50 py-1.5">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-[#222838]">
                    Pick Trade to Audit
                  </div>
                  {trades.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400 text-center">No trades available in journal</div>
                  ) : (
                    trades.slice(0, 15).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          handleSelectTrade(t);
                          setIsTradeSelectorOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-indigo-50 dark:hover:bg-[#1d2334] transition-colors border-b border-slate-100 dark:border-[#1f2536] last:border-0 flex items-center justify-between"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[10px] font-black ${
                                t.direction === 'BUY' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-rose-500/20 text-rose-500'
                              }`}
                            >
                              {t.direction}
                            </span>
                            {t.instrument}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {t.date} • {t.setup}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold font-mono ${
                            t.netPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {t.netPnL >= 0 ? `+$${t.netPnL.toFixed(1)}` : `-$${Math.abs(t.netPnL).toFixed(1)}`}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Suggested Quick Prompt Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {QUICK_PROMPTS.map((qp, index) => {
          const Icon = qp.icon;
          return (
            <button
              key={index}
              onClick={() => handleSendMessage(qp.prompt)}
              disabled={isLoading || qp.disabled}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border shrink-0 ${
                qp.disabled
                  ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-[#141722] border-slate-200 dark:border-[#222838] text-slate-400'
                  : 'bg-white dark:bg-[#141722] border-slate-200 dark:border-[#232a3c] text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-[#1c2234] shadow-xs cursor-pointer active:scale-95'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${qp.color}`} />
              <span>{qp.title}</span>
            </button>
          );
        })}
      </div>

      {/* Main Chat Conversation Container */}
      <div className="flex-1 bg-white dark:bg-[#121622] border border-slate-200 dark:border-[#22283a] rounded-2xl shadow-xl flex flex-col overflow-hidden min-h-[420px]">
        {/* Messages List Area */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4">
          {messages.map((msg) => {
            const isBot = msg.role === 'assistant';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 sm:gap-4 ${isBot ? 'justify-start' : 'justify-end'} animate-in fade-in duration-200`}
              >
                {isBot && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-600/20 mt-1">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[90%] sm:max-w-[80%] rounded-2xl p-4 shadow-sm relative group ${
                    isBot
                      ? 'bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#252c3e] text-slate-800 dark:text-slate-200'
                      : 'bg-indigo-600 text-white shadow-indigo-600/20'
                  }`}
                >
                  {/* Selected Trade Tag Header inside message */}
                  {msg.selectedTradeSummary && (
                    <div
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md mb-2 inline-flex items-center gap-1 ${
                        isBot
                          ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'bg-indigo-700/80 text-indigo-100'
                      }`}
                    >
                      <Target className="w-3 h-3" />
                      Auditing Trade: {msg.selectedTradeSummary}
                    </div>
                  )}

                  {/* Message Content */}
                  <div className="space-y-1">
                    {isBot ? (
                      msg.content ? (
                        <div className="markdown-body prose dark:prose-invert max-w-none text-xs sm:text-sm leading-relaxed">
                          <Markdown>{msg.content}</Markdown>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 py-1 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                          <RefreshCw className="w-4 h-4 text-emerald-500 animate-spin" />
                          <span>PipVAULT AI is analyzing your journal data and diagnosing execution...</span>
                        </div>
                      )
                    ) : (
                      <p className="text-xs sm:text-sm font-medium whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    )}
                  </div>

                  {/* Footer with Timestamp and Copy */}
                  {(msg.content || !isBot) && (
                    <div
                      className={`mt-2.5 pt-2 border-t flex items-center justify-between text-[10px] ${
                        isBot
                          ? 'border-slate-200/80 dark:border-[#222838] text-slate-400'
                          : 'border-indigo-500/60 text-indigo-200'
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {isBot && msg.content && (
                        <button
                          onClick={() => handleCopy(msg.content, msg.id)}
                          className="flex items-center gap-1 opacity-60 hover:opacity-100 transition-opacity text-slate-500 dark:text-slate-400 hover:text-indigo-500 dark:hover:text-indigo-400"
                          title="Copy Response"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span className="text-emerald-500">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {!isBot && (
                  <div className="w-8 h-8 rounded-xl bg-slate-800 dark:bg-slate-700 text-white flex items-center justify-center shrink-0 shadow-md mt-1">
                    <User className="w-4 h-4 text-slate-200" />
                  </div>
                )}
              </div>
            );
          })}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 sm:p-4 bg-slate-50 dark:bg-[#0e111a] border-t border-slate-200 dark:border-[#202636]">
          <div className="flex items-end gap-2 bg-white dark:bg-[#161a26] border border-slate-200 dark:border-[#262d40] rounded-2xl p-2 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-inner">
            <textarea
              ref={textareaRef}
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                selectedTradeForAudit
                  ? `Ask PipVAULT AI about ${selectedTradeForAudit.instrument} (${selectedTradeForAudit.direction}) or any journal question... (Enter to send)`
                  : 'Ask about trade mistakes, win rates, setups, or request motivation... (Enter to send)'
              }
              rows={2}
              className="flex-1 bg-transparent resize-none outline-none text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 px-2 py-1 max-h-32 min-h-[44px]"
            />

            <button
              onClick={() => handleSendMessage()}
              disabled={!inputPrompt.trim() || isLoading}
              className={`p-2.5 rounded-xl font-bold transition-all flex items-center justify-center shrink-0 ${
                !inputPrompt.trim() || isLoading
                  ? 'bg-slate-200 dark:bg-[#202738] text-slate-400 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 cursor-pointer active:scale-95'
              }`}
              title="Send to PipVAULT AI"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-between mt-2 px-1 text-[11px] text-slate-400">
            <span>Powered by {geminiKeyService.getPreferredModel().replace(/-/g, ' ').toUpperCase()} • Full Journal Privacy & Grounded Reasoning</span>
            <span className="hidden sm:inline">Shift + Enter for new line</span>
          </div>
        </div>
      </div>
    </div>
  );
};
