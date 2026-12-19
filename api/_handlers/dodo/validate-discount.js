import DodoPayments from 'dodopayments';
import { resolveDodoEnvironment } from './_helpers.js';

const DISCOUNT_CODE_REGEX = /^[A-Z0-9_-]+$/;

async function parseJsonBody(req) {
  if (req?.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req?.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        return {};
      }
    }
  }
  return {};
}

function pickCurrencyOption(currencyOptions, requestedCurrency) {
  if (!Array.isArray(currencyOptions) || currencyOptions.length === 0) return null;
  const target = String(requestedCurrency || '').trim().toUpperCase();
  if (target) {
    const exact = currencyOptions.find(
      (opt) => opt && typeof opt.currency === 'string' && opt.currency.toUpperCase() === target
    );
    if (exact) return exact;
  }
  const defaultOpt = currencyOptions.find((opt) => opt && opt.is_default === true);
  if (defaultOpt) return defaultOpt;
  return currencyOptions[0] || null;
}

function parseTimestampMs(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

async function fetchDiscountByCode(client, apiKey, dodoEnv, code) {
  if (typeof client?.discounts?.retrieveByCode === 'function') {
    return await client.discounts.retrieveByCode(code);
  }

  // Fallback for older dodopayments SDK versions without discounts.retrieveByCode
  const response = await fetch(
    `${dodoEnv.baseUrl}/discounts/code/${encodeURIComponent(code)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    }
  );
  if (!response.ok) {
    const err = new Error(`Dodo discount lookup failed (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return await response.json();
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ valid: false, reason: 'Method not allowed.' });
    return;
  }

  const body = await parseJsonBody(req);
  const rawCode = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
  const requestedCurrency =
    typeof body?.currency === 'string' && body.currency.trim()
      ? body.currency.trim().toUpperCase().slice(0, 6)
      : 'USD';

  if (!rawCode) {
    res.status(400).json({ valid: false, reason: 'Enter a discount code to apply.' });
    return;
  }

  if (rawCode.length < 3 || rawCode.length > 16 || !DISCOUNT_CODE_REGEX.test(rawCode)) {
    res.status(400).json({
      valid: false,
      reason: 'Discount codes must be 3–16 characters (letters, numbers, _ or -).',
    });
    return;
  }

  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  const proProductId = process.env.DODO_PRO_PRODUCT_ID?.trim();
  if (!apiKey || !proProductId) {
    res.status(503).json({
      valid: false,
      reason: 'Discount validation is temporarily unavailable. Try again shortly.',
    });
    return;
  }

  const dodoEnv = resolveDodoEnvironment(apiKey);
  const client = new DodoPayments({
    bearerToken: apiKey,
    environment: dodoEnv.environment,
  });

  let discount;
  try {
    discount = await fetchDiscountByCode(client, apiKey, dodoEnv, rawCode);
  } catch (err) {
    const status = err?.status ?? err?.statusCode ?? err?.response?.status ?? null;
    if (status === 404) {
      res.status(200).json({
        valid: false,
        reason: 'Discount code not found.',
      });
      return;
    }

    console.error('[api/dodo/validate-discount] Dodo lookup error:', {
      mode: dodoEnv.mode,
      environment: dodoEnv.environment,
      status,
      code: err?.error?.code || err?.code || null,
    });
    res.status(502).json({
      valid: false,
      reason: 'Could not verify code right now. Try again.',
    });
    return;
  }

  if (!discount || typeof discount !== 'object') {
    res.status(200).json({
      valid: false,
      reason: 'Discount code not found.',
    });
    return;
  }

  const nowMs = Date.now();
  const startsAtMs = parseTimestampMs(discount.starts_at);
  if (startsAtMs !== null && startsAtMs > nowMs) {
    res.status(200).json({
      valid: false,
      reason: 'This discount code is not active yet.',
    });
    return;
  }

  const expiresAtMs = parseTimestampMs(discount.expires_at);
  if (expiresAtMs !== null && expiresAtMs <= nowMs) {
    res.status(200).json({
      valid: false,
      reason: 'This discount code has expired.',
    });
    return;
  }

  const usageLimit =
    typeof discount.usage_limit === 'number' && Number.isFinite(discount.usage_limit)
      ? discount.usage_limit
      : null;
  const timesUsed =
    typeof discount.times_used === 'number' && Number.isFinite(discount.times_used)
      ? discount.times_used
      : 0;
  if (usageLimit !== null && timesUsed >= usageLimit) {
    res.status(200).json({
      valid: false,
      reason: 'This discount code has reached its usage limit.',
    });
    return;
  }

  const restrictedTo = Array.isArray(discount.restricted_to) ? discount.restricted_to : [];
  if (restrictedTo.length > 0 && !restrictedTo.includes(proProductId)) {
    res.status(200).json({
      valid: false,
      reason: 'This code does not apply to PipVault Pro.',
    });
    return;
  }

  const discountType = discount.type === 'flat' ? 'flat' : 'percentage';
  const matchedOption = pickCurrencyOption(discount.currency_options, requestedCurrency);

  let percentOff = null;
  let flatAmountMinor = null;
  let maxCapMinor = null;
  let currency = null;

  if (discountType === 'percentage') {
    // Dodo returns percentage amount in basis points (e.g. 6500 = 65%, 10000 = 100%)
    const rawBasisPoints =
      typeof discount.amount === 'number' && Number.isFinite(discount.amount) ? discount.amount : 0;
    const computed = Math.round((rawBasisPoints / 100) * 100) / 100;
    percentOff = Math.min(100, Math.max(0, computed));

    if (
      matchedOption &&
      typeof matchedOption.max_amount_possible === 'number' &&
      Number.isFinite(matchedOption.max_amount_possible) &&
      matchedOption.max_amount_possible > 0
    ) {
      maxCapMinor = matchedOption.max_amount_possible;
      currency =
        typeof matchedOption.currency === 'string' && matchedOption.currency.trim()
          ? matchedOption.currency.trim().toUpperCase()
          : null;
    }
  } else {
    if (
      matchedOption &&
      typeof matchedOption.max_amount_possible === 'number' &&
      Number.isFinite(matchedOption.max_amount_possible) &&
      matchedOption.max_amount_possible >= 0
    ) {
      flatAmountMinor = matchedOption.max_amount_possible;
      currency =
        typeof matchedOption.currency === 'string' && matchedOption.currency.trim()
          ? matchedOption.currency.trim().toUpperCase()
          : null;
    }
  }

  const subscriptionCycles =
    typeof discount.subscription_cycles === 'number' &&
    Number.isFinite(discount.subscription_cycles) &&
    discount.subscription_cycles > 0
      ? discount.subscription_cycles
      : null;

  const requiresDodoVerification = discount.customer_eligibility === 'specific';

  res.status(200).json({
    valid: true,
    code: String(discount.code || rawCode).trim().toUpperCase(),
    name: typeof discount.name === 'string' && discount.name.trim() ? discount.name.trim() : null,
    type: discountType,
    percentOff,
    flatAmountMinor,
    currency,
    subscriptionCycles,
    maxCapMinor,
    ...(requiresDodoVerification ? { requiresDodoVerification: true } : {}),
    mode: dodoEnv.mode,
  });
}
