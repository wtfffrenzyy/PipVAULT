// Self-contained Vercel Serverless & Express handler for PipVault robot studio voice clips.
// Intentionally has ZERO external npm dependencies, ZERO firebase-admin imports, and ZERO imports from src/.

const GROQ_SPEECH_ENDPOINT = 'https://api.groq.com/openai/v1/audio/speech';
const GROQ_TTS_MODEL = 'canopylabs/orpheus-v1-english';
// Cold, flat, ruthless male voice base for Ultron-style Web Audio AI processing
const GROQ_TTS_VOICE = 'daniel';
const UPSTREAM_TIMEOUT_MS = 20_000;

const VOICE_LINES: Readonly<Record<string, string>> = Object.freeze({
  // 8 RANDOM COLD-OPENS
  open_1: "[chuckle] Oh look, the market's favorite charity just logged in.",
  open_2: '[chuckle] Back already? Your broker must be shopping for a second yacht.',
  open_3: '[sigh] Ah, the human stop-loss magnet has arrived.',
  open_4: '[chuckle] Welcome back, king of buying the absolute top.',
  open_5: '[sigh] You again? I thought you finally updated your resume.',
  open_6: "[chuckle] Opening PipVault like it's gonna resurrect your balance.",
  open_7: "[chuckle] Don't worry bro, LinkedIn is still waiting for you.",
  open_8: '[sigh] Brace yourself. Your stats are still disgusting.',

  // 4 RANDOM "ASK FIRST" PROMPTS
  ask_1: 'Wanna hear a brutal truth real quick?',
  ask_2: 'Can I destroy your ego for two seconds?',
  ask_3: 'Ready for a quick reality check?',
  ask_4: 'Can I be painfully honest with you?',

  // 4 RANDOM "NO" BUTTON COMEBACKS
  no_1: '[chuckle] Haha, cute that you think you have a choice.',
  no_2: "[chuckle] Too bad, I'm talking anyway. Sit down.",
  no_3: '[chuckle] You said no? Just like you say no to your stop loss.',
  no_4: '[sigh] Denied. Now shut up and take this roast.',

  // 18 EXTREME SAVAGE EGO-DESTROYERS (GENERAL POOL)
  savage_1: "You're not a trader, you're a full-time liquidity donor.",
  savage_2: '[chuckle] Smart money concepts? Bro, you are the dumb money.',
  savage_3: '[chuckle] Drew nineteen I C T boxes just to get wicked out in twelve seconds.',
  savage_4: '[sigh] Fair value gap? The only gap here is between your trades and reality.',
  savage_5: '[chuckle] Prop firms literally put your photo on their employee of the month wall.',
  savage_6: '[chuckle] Failed more challenges than a sleep-deprived college dropout.',
  savage_7: '[sigh] Your risk management is basically closing your eyes and praying.',
  savage_8: "[chuckle] One more red candle and you're flipping burgers by Friday.",
  savage_9: '[chuckle] Calling yourself a trader with that equity curve is identity theft.',
  savage_10: '[sigh] Studying charts six hours a day just to click the wrong button.',
  savage_11: '[chuckle] Even a blindfolded pigeon has a better win rate than you.',
  savage_12: "Your stop loss isn't protection, it's a target.",
  savage_13: '[chuckle] Still calling pure gambling an A-plus setup? Delusional.',
  savage_14: '[sigh] Your journal reads like a horror movie with zero survivors.',
  savage_15: '[chuckle] Keep trading like this and your bank account will file a restraining order.',
  savage_16: "The market doesn't hate you. You just suck at clicking.",
  savage_17: "[sigh] Trading one-minute candles like your mental health isn't already cooked.",
  savage_18: "[chuckle] You don't need a new strategy, you need an exorcism.",

  // 13 BRUTAL LIVE JOURNAL ROASTS
  j_loss_streak_1: '[sigh] Another red streak. Unplug the router before you wipe the whole account.',
  j_loss_streak_2: "[chuckle] Losing back-to-back like you're allergic to profit.",
  j_win_streak: "[chuckle] A few green trades and suddenly you think you're Jordan Belfort. Watch what happens next.",
  j_no_sl: '[chuckle] Zero stop loss? Bro trades like he has infinite respawns.',
  j_low_wr: "[sigh] That win rate isn't an edge, it's a cry for help.",
  j_drawdown: '[sigh] Your equity curve fell off a cliff and forgot the parachute.',
  j_overtrading: '[sigh] Clicking buy and sell like a cracked-out slot machine. Go touch grass.',
  j_gold_loss: '[chuckle] Gold has been robbing you all month and you still crawl back begging for more.',
  j_worst_pair: '[sigh] That pair owns your soul. Stop donating to it.',
  j_mistake: '[sigh] Same rookie mistake again? Your brain has zero stop loss either.',
  j_empty: "[chuckle] Zero trades logged. Honestly, smartest move you've made all week.",
  j_fresh_win: '[chuckle] Nice win. Now close the app before you donate it right back.',
  j_fresh_loss: "[sigh] Fresh loss. I already know your finger is itching to revenge trade. Don't.",

  // 13 CAUGHT-IN-4K MIND-READS & TAB PEEPS
  m_privacy_1: "[chuckle] Blurring the numbers won't cure the trauma, bro.",
  m_privacy_2: "[chuckle] Hiding your P and L like I don't already know it's bleeding.",
  m_switch_account: "[chuckle] Hopping to a fresh account like the bad habits didn't come with you.",
  m_timeframe: '[chuckle] Zooming out to pretend that drawdown is just a tiny scratch. Cute.',
  m_back_charts: '[chuckle] Back from TradingView? Did you cook, or did you get cooked?',
  m_screenshots: '[chuckle] Staring at old setups like an ex who already moved on.',
  m_tab_trades: "[sigh] Scrolling through your trade history? That's basically self-torture.",
  m_tab_analytics: "[chuckle] Checking analytics won't magically summon a profitable strategy.",
  m_tab_calendar: '[sigh] That calendar has more red than a crime scene.',
  m_tab_settings: "[chuckle] Changing settings won't fix those horrific entries, bro.",
  m_late_night: '[sigh] Trading at this hour? Sleep deprivation plus zero discipline, what could go wrong.',
  m_weekend: "[chuckle] Market's closed and you're still losing sleep over charts. Tragic.",
  m_idle: "[sigh] Staring at the screen won't move the candles, genius.",
});

function extractVoiceId(req: any): string {
  // Optional cache-busting query param `req.query.v` (e.g. ?v=3) is intentionally accepted and ignored.
  void req?.query?.v;

  const rawFromQuery = req?.query?.id;
  if (typeof rawFromQuery === 'string') {
    return rawFromQuery.trim();
  }
  if (Array.isArray(rawFromQuery) && typeof rawFromQuery[0] === 'string') {
    return rawFromQuery[0].trim();
  }
  if (typeof req?.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return (parsed.searchParams.get('id') || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

export default async function handler(req: any, res: any): Promise<void> {
  const method = typeof req?.method === 'string' ? req.method.toUpperCase() : 'GET';
  if (method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const voiceId = extractVoiceId(req);
  if (!voiceId || !Object.prototype.hasOwnProperty.call(VOICE_LINES, voiceId)) {
    res.status(400).json({ error: 'Invalid voice id.' });
    return;
  }

  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  if (!groqKey) {
    res.status(500).json({ error: 'Voice service is not configured.' });
    return;
  }

  const script = VOICE_LINES[voiceId];
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetch(GROQ_SPEECH_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_TTS_MODEL,
        input: script,
        voice: GROQ_TTS_VOICE,
        response_format: 'wav',
      }),
      signal: controller.signal,
    });

    if (!upstream.ok) {
      let detail = '';
      try {
        detail = (await upstream.text()).slice(0, 300);
      } catch {
        detail = '';
      }
      console.error(
        `[robo-voice] Groq Orpheus upstream error (${upstream.status}) for "${voiceId}"${
          detail ? `: ${detail}` : ''
        }`
      );
      res.status(502).json({ error: 'Failed to generate voice clip.' });
      return;
    }

    const audioBuffer = Buffer.from(await upstream.arrayBuffer());
    if (audioBuffer.length === 0) {
      console.error(`[robo-voice] Groq Orpheus returned empty audio for "${voiceId}"`);
      res.status(502).json({ error: 'Empty audio response from voice provider.' });
      return;
    }

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    res.setHeader('X-Voice-Id', voiceId);
    res.setHeader('Content-Length', String(audioBuffer.length));
    res.status(200).send(audioBuffer);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[robo-voice] Upstream request failed for "${voiceId}": ${message}`);
    res.status(502).json({ error: 'Voice provider request failed.' });
  } finally {
    clearTimeout(timeoutId);
  }
}
