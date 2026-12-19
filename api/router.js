import coachHandler from './_handlers/coach.js';
import roboVoiceHandler from './_handlers/robo-voice.js';
import mt5ScreenshotHandler from './_handlers/mt5-screenshot.js';
import leaderboardHandler from './_handlers/leaderboard.js';
import leaderboardSyncHandler from './_handlers/leaderboard-sync.js';
import sendWelcomeEmailHandler from './_handlers/send-welcome-email.js';
import sendVerificationEmailHandler from './_handlers/send-verification-email.js';
import sendResetEmailHandler from './_handlers/send-reset-email.js';
import dodoCreateCheckoutHandler from './_handlers/dodo/create-checkout.js';
import dodoCustomerPortalHandler from './_handlers/dodo/customer-portal.js';
import dodoSessionStatusHandler from './_handlers/dodo/session-status.js';
import dodoValidateDiscountHandler from './_handlers/dodo/validate-discount.js';
import sendMagicLinkHandler from './_handlers/auth/send-magic-link.js';
import mt5TokenHandler from './_handlers/mt5/token.js';
import mt5StatusHandler from './_handlers/mt5/status.js';
import mt5PingHandler from './_handlers/mt5/ping.js';
import mt5SyncHandler from './_handlers/mt5/sync.js';

function resolveApiRoute(req) {
  let raw = '';
  const queryRoute = req?.query?.__route;

  if (typeof queryRoute === 'string') {
    raw = queryRoute;
  } else if (Array.isArray(queryRoute) && queryRoute.length > 0) {
    raw = queryRoute.filter((part) => typeof part === 'string').join('/');
  } else if (typeof req?.url === 'string') {
    try {
      const parsed = new URL(req.url, 'https://pipvaultjournal.com');
      raw = parsed.pathname.replace(/^\/api\/?/i, '');
    } catch {
      raw = '';
    }
  }

  return String(raw || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/');
}

export default async function handler(req, res) {
  const route = resolveApiRoute(req);

  try {
    switch (route) {
      case 'coach':
        return await coachHandler(req, res);

      case 'robo-voice':
        return await roboVoiceHandler(req, res);

      case 'mt5-screenshot':
        return await mt5ScreenshotHandler(req, res);

      case 'leaderboard':
        return await leaderboardHandler(req, res);

      case 'leaderboard-sync':
        return await leaderboardSyncHandler(req, res);

      case 'send-welcome-email':
        return await sendWelcomeEmailHandler(req, res);

      case 'send-verification-email':
        return await sendVerificationEmailHandler(req, res);

      case 'send-reset-email':
        return await sendResetEmailHandler(req, res);

      case 'dodo/create-checkout':
        return await dodoCreateCheckoutHandler(req, res);

      case 'dodo/customer-portal':
        return await dodoCustomerPortalHandler(req, res);

      case 'dodo/session-status':
        return await dodoSessionStatusHandler(req, res);

      case 'dodo/validate-discount':
        return await dodoValidateDiscountHandler(req, res);

      case 'auth/send-magic-link':
        return await sendMagicLinkHandler(req, res);

      case 'mt5/token':
        return await mt5TokenHandler(req, res);

      case 'mt5/status':
        return await mt5StatusHandler(req, res);

      case 'mt5/ping':
        return await mt5PingHandler(req, res);

      case 'mt5/sync':
        return await mt5SyncHandler(req, res);

      case 'health':
        if ((req?.method || 'GET').toUpperCase() !== 'GET') {
          res.status(405).json({ error: 'Method not allowed.' });
          return;
        }
        res.status(200).json({
          status: 'ok',
          service: 'pipvault',
          timestamp: new Date().toISOString(),
        });
        return;

      case 'news/calendar':
        if ((req?.method || 'GET').toUpperCase() !== 'GET') {
          res.status(405).json({ error: 'Method not allowed.' });
          return;
        }
        res.status(200).json({
          success: true,
          updatedAt: new Date().toISOString(),
          timeZone: 'UTC',
        });
        return;

      case 'news/headlines':
        if ((req?.method || 'GET').toUpperCase() !== 'GET') {
          res.status(405).json({ error: 'Method not allowed.' });
          return;
        }
        res.status(200).json({
          success: true,
          updatedAt: new Date().toISOString(),
        });
        return;

      default:
        res.setHeader?.('Cache-Control', 'no-store');
        res.status(404).json({ error: 'API route not found', route });
        return;
    }
  } catch (err) {
    console.error(`[api/router] Unhandled error on route "${route}":`, err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
}
