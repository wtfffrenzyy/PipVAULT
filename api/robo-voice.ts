// Self-contained Vercel Serverless & Express handler for PipVault robot studio voice clips.
// Intentionally has ZERO external npm dependencies, ZERO firebase-admin imports, and ZERO imports from src/.

const GROQ_SPEECH_ENDPOINT = 'https://api.groq.com/openai/v1/audio/speech';
const GROQ_TTS_MODEL = 'canopylabs/orpheus-v1-english';
// Swap between "hannah", "troy", "daniel", or "austin" (Groq Orpheus voices)
const GROQ_TTS_VOICE = 'hannah';
const UPSTREAM_TIMEOUT_MS = 20_000;

const VOICE_LINES: Readonly<Record<string, string>> = Object.freeze({
  intro_1: '[cheerful] Hey hey! Down here!',
  intro_2: '[chuckle] Yeah, the only thing between you and a nine to five.',
  back_from_charts: '[chuckle] Back from the charts? Did you win, or donate again?',
  switch_account: '[chuckle] Running away to another account, huh? Same bad habits.',
  switch_timeframe: "[sigh] Zooming out won't hide that drawdown, bro.",
  screenshots_tab: "[chuckle] Looking at old charts like your ex's photos.",
  privacy_on: "[chuckle] Hiding your balance? Yeah, I'd hide it too.",
  fresh_win: 'Nice win. Now close the app before you give it all back.',
  fresh_loss: "[sigh] Fresh loss... I know you're thinking about revenge trading. Don't.",
  idle_staring: "[sigh] Staring at the equity curve won't push it up, bro.",
  weekend: "[chuckle] Market's closed. Why are you still here?",
  late_night: '[sigh] Up this late staring at charts? Go sleep before you blow it.',
  empty_journal: "[chuckle] Zero trades? Can't lose if you never click buy.",
  loss_streak: '[sigh] Another losing streak. Step away from the mouse.',
  win_streak: '[chuckle] Hot streak, huh? Your ego is about to blow this.',
  no_sl: '[chuckle] No stop loss? Trading on pure vibes and prayers.',
  overtrading: '[sigh] That many trades today? Calm down, casino boy.',
  worst_pair: '[chuckle] Stop trading that pair, bro. It treats your account like an ATM.',
  low_wr: '[chuckle] That win rate? Even a coin flip beats you.',
  drawdown: '[sigh] Your equity curve looks like a ski slope.',
  mistake_repeat: '[sigh] Same mistake again? Zero self control.',
  general_roast: "[chuckle] Funded? Bro, you're the one funding the prop firm.",
  ask_speak: '[cheerful] Psst! Wanna hear something real quick?',
  speak_anyway: "[giggle] Haha! I'll speak anyway!",
  tab_trades: '[chuckle] Scrolling through your trade history? Trying to forget that red one?',
  tab_analytics: "[chuckle] Staring at analytics won't magically turn that win rate green.",
  tab_calendar: '[sigh] Looking for a green day on that calendar like a needle in a haystack.',
  tab_settings: "[chuckle] Changing settings won't fix your entries, bro.",
});

function extractVoiceId(req: any): string {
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
