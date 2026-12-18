import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import dns from 'dns';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import coachHandler from './api/_handlers/coach.js';
import roboVoiceHandler from './api/_handlers/robo-voice.js';
import mt5ScreenshotHandler from './api/_handlers/mt5-screenshot.js';
import leaderboardHandler from './api/_handlers/leaderboard.js';
import leaderboardSyncHandler from './api/_handlers/leaderboard-sync.js';
import sendWelcomeEmailHandler from './api/_handlers/send-welcome-email.js';
import sendVerificationEmailHandler from './api/_handlers/send-verification-email.js';
import sendResetEmailHandler from './api/_handlers/send-reset-email.js';
import dodoCreateCheckoutHandler from './api/_handlers/dodo/create-checkout.js';
import dodoWebhookHandler from './api/dodo/webhook.js';
import dodoCustomerPortalHandler from './api/_handlers/dodo/customer-portal.js';
import dodoSessionStatusHandler from './api/_handlers/dodo/session-status.js';
import sendMagicLinkHandler from './api/_handlers/auth/send-magic-link.js';

dotenv.config();

// Prioritize IPv4 in container environments
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // ignore if not supported
}

process.on('uncaughtException', (err) => {
  console.error('Unhandled process exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Dodo webhook requires the exact unparsed raw request body for cryptographic verification
  app.post('/api/dodo/webhook', express.raw({ type: '*/*' }), async (req: Request, res: Response) => {
    await dodoWebhookHandler(req, res);
  });

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Health check endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'pipvault',
      timestamp: new Date().toISOString(),
    });
  });

  // Economic News Calendar Endpoint
  app.get('/api/news/calendar', (_req: Request, res: Response) => {
    try {
      res.json({
        success: true,
        updatedAt: new Date().toISOString(),
        timeZone: 'UTC',
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch economic calendar' });
    }
  });

  // Market News Headlines Endpoint
  app.get('/api/news/headlines', (_req: Request, res: Response) => {
    try {
      res.json({
        success: true,
        updatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch headlines' });
    }
  });

  // PipVault AI Coach (Text-Only Groq Proxy + Firebase Auth + Daily UTC Quota)
  app.all('/api/coach', async (req: Request, res: Response) => {
    await coachHandler(req, res);
  });

  // PipVault Robot Studio Voice (Groq Orpheus TTS + Immutable Edge Cache)
  app.get('/api/robo-voice', async (req: Request, res: Response) => {
    await roboVoiceHandler(req, res);
  });

  // MetaTrader 5 Mobile Screenshot AI Vision Importer
  app.all('/api/mt5-screenshot', async (req: Request, res: Response) => {
    await mt5ScreenshotHandler(req, res);
  });

  // Privacy-First Skill-Normalized Leaderboard Snapshot (1-read + Edge Cache)
  app.get('/api/leaderboard', async (req: Request, res: Response) => {
    await leaderboardHandler(req, res);
  });

  // Incremental Authenticated Leaderboard Sync
  app.post('/api/leaderboard-sync', async (req: Request, res: Response) => {
    await leaderboardSyncHandler(req, res);
  });

  // Branded Obsidian Glass Email Delivery (Welcome, Verification, Password Reset)
  app.post('/api/send-welcome-email', async (req: Request, res: Response) => {
    await sendWelcomeEmailHandler(req, res);
  });
  app.post('/api/send-verification-email', async (req: Request, res: Response) => {
    await sendVerificationEmailHandler(req, res);
  });
  app.post('/api/send-reset-email', async (req: Request, res: Response) => {
    await sendResetEmailHandler(req, res);
  });

  // Dodo Payments Checkout Session Creation (Authenticated)
  app.post('/api/dodo/create-checkout', async (req: Request, res: Response) => {
    await dodoCreateCheckoutHandler(req, res);
  });

  // Dodo Payments Customer Billing Portal Session (Authenticated)
  app.post('/api/dodo/customer-portal', async (req: Request, res: Response) => {
    await dodoCustomerPortalHandler(req, res);
  });

  // Dodo Payments Checkout Session Status Poller
  app.get('/api/dodo/session-status', async (req: Request, res: Response) => {
    await dodoSessionStatusHandler(req, res);
  });

  // Passwordless 1-Click Pro Magic Login Email Resend (Rate-Limited)
  app.post('/api/auth/send-magic-link', async (req: Request, res: Response) => {
    await sendMagicLinkHandler(req, res);
  });

  // Standard JSON error handling middleware
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Internal server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Internal server error' });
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
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PipVAULT server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PipVAULT server:', err);
  process.exit(1);
});
