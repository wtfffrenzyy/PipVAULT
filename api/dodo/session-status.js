import DodoPayments from 'dodopayments';

const SESSION_ID_REGEX = /^cks_[a-zA-Z0-9_-]{8,64}$/;

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  let rawSessionId = '';
  if (typeof req?.query?.sessionId === 'string') {
    rawSessionId = req.query.sessionId.trim();
  } else if (typeof req?.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      rawSessionId = (parsed.searchParams.get('sessionId') || '').trim();
    } catch {
      rawSessionId = '';
    }
  }

  if (!rawSessionId || !SESSION_ID_REGEX.test(rawSessionId)) {
    res.status(400).json({ error: 'Invalid or missing checkout session ID.' });
    return;
  }

  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({ error: 'Billing service is not configured.' });
    return;
  }

  const envMode =
    process.env.DODO_PAYMENTS_ENV?.trim().toLowerCase() === 'live'
      ? 'live_mode'
      : 'test_mode';

  try {
    const client = new DodoPayments({
      bearerToken: apiKey,
      environment: envMode,
    });

    const session = await client.checkoutSessions.retrieve(rawSessionId);

    res.status(200).json({
      paymentStatus: session?.payment_status ?? null,
      paymentId: session?.payment_id ?? null,
      customerEmail: session?.customer_email ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to retrieve checkout status.';
    console.error('[api/dodo/session-status] Retrieve error:', message);
    res.status(502).json({ error: 'Unable to check payment status right now.' });
  }
}
