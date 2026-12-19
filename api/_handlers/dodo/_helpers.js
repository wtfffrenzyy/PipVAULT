const DODO_HOSTS = {
  test_mode: 'https://test.dodopayments.com',
  live_mode: 'https://live.dodopayments.com',
};

function normalizeEnvSetting(raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'live' || value === 'live_mode' || value === 'production' || value === 'prod') {
    return 'live_mode';
  }
  if (value === 'test' || value === 'test_mode' || value === 'sandbox' || value === 'dev') {
    return 'test_mode';
  }
  return '';
}

/**
 * Resolves the Dodo environment safely.
 * The API key prefix (`dodo_test_` vs `dodo_live_`) always wins over `DODO_PAYMENTS_ENV`
 * so a mismatched env variable never sends a test key to live or a live key to test.
 */
export function resolveDodoEnvironment(apiKey) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  const rawEnvSetting = String(process.env.DODO_PAYMENTS_ENV || '').trim();
  const normalizedEnv = normalizeEnvSetting(rawEnvSetting);

  let keyDerivedEnv = '';
  let keyPrefix = 'unknown';
  if (key.startsWith('dodo_live_')) {
    keyDerivedEnv = 'live_mode';
    keyPrefix = 'dodo_live_';
  } else if (key.startsWith('dodo_test_')) {
    keyDerivedEnv = 'test_mode';
    keyPrefix = 'dodo_test_';
  }

  const hasMismatch = Boolean(keyDerivedEnv && normalizedEnv && keyDerivedEnv !== normalizedEnv);
  if (hasMismatch) {
    console.error('[Dodo Config Mismatch]', {
      keyPrefix,
      envSetting: rawEnvSetting || '(unset)',
      resolvedEnvironment: keyDerivedEnv,
      reason: 'DODO_PAYMENTS_ENV does not match DODO_PAYMENTS_API_KEY prefix; using key prefix.',
    });
  }

  const environment = keyDerivedEnv || normalizedEnv || 'test_mode';
  const mode = environment === 'live_mode' ? 'live' : 'test';
  return {
    environment,
    mode,
    baseUrl: DODO_HOSTS[environment],
    keyPrefix,
    envSetting: rawEnvSetting || '(unset)',
    hasMismatch,
  };
}

function isLocalhostHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/**
 * Builds a validated origin URL for Dodo return_url / cancel_url.
 * Enforces https: on all non-localhost origins.
 */
export function buildSafeCheckoutOrigin(req, fallbackOriginFn) {
  const fallback = typeof fallbackOriginFn === 'function' ? fallbackOriginFn() : 'https://pipvaultjournal.com';
  const hostHeader = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
  const protoHeader = req?.headers?.['x-forwarded-proto'] || 'https';
  const rawHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const rawProto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;

  const candidates = [];
  if (typeof rawHost === 'string' && rawHost.trim()) {
    const cleanHost = rawHost.split(',')[0].trim();
    const cleanProto = typeof rawProto === 'string' ? rawProto.split(',')[0].trim().toLowerCase() : 'https';
    if (cleanHost && !cleanHost.includes('0.0.0.0')) {
      const protocol = cleanProto === 'http' ? 'http' : 'https';
      candidates.push(`${protocol}://${cleanHost}`);
    }
  }
  candidates.push(fallback);

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' && !isLocalhostHost(parsed.hostname)) {
        parsed.protocol = 'https:';
      }
      if (parsed.protocol === 'https:' || isLocalhostHost(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // Try next candidate
    }
  }

  return 'https://pipvaultjournal.com';
}

/**
 * Extracts safe diagnostic fields from a Dodo SDK error without logging headers or secrets.
 */
const KNOWN_CHECKOUT_FIELDS = [
  'billing_address.zipcode',
  'billing_address.zip',
  'billing_address.postal_code',
  'billing_address.street',
  'billing_address.city',
  'billing_address.state',
  'billing_address.country',
  'billing_address',
  'customer.phone_number',
  'customer.email',
  'customer.name',
  'phone_number',
  'discount_codes',
  'discount_code',
  'product_cart',
  'product_id',
  'allowed_payment_method_types',
  'billing_currency',
  'return_url',
  'cancel_url',
];

function extractFailingFieldFromText(text) {
  const lower = String(text || '').toLowerCase();
  if (!lower) return null;
  for (const field of KNOWN_CHECKOUT_FIELDS) {
    if (lower.includes(field)) return field;
  }
  const match = lower.match(/\b([a-z_]+(?:\.[a-z_]+)+)\b/);
  if (match && match[1]) {
    return match[1].slice(0, 64);
  }
  return null;
}

export function extractDodoErrorInfo(err) {
  const statusCandidate = err?.status ?? err?.statusCode ?? err?.response?.status;
  const status = typeof statusCandidate === 'number' && Number.isFinite(statusCandidate)
    ? statusCandidate
    : null;

  const nestedErr = err?.error && typeof err.error === 'object' ? err.error : null;
  const codeCandidate =
    nestedErr?.code ??
    nestedErr?.error_code ??
    nestedErr?.type ??
    err?.code ??
    '';
  const code = typeof codeCandidate === 'string' ? codeCandidate.trim().slice(0, 80) : '';

  const messageCandidate =
    (typeof nestedErr?.message === 'string' && nestedErr.message) ||
    (typeof err?.message === 'string' && err.message) ||
    'Unknown Dodo Payments error.';
  const message = messageCandidate.trim().slice(0, 400);

  const explicitField =
    (typeof nestedErr?.field === 'string' && nestedErr.field.trim()) ||
    (typeof nestedErr?.param === 'string' && nestedErr.param.trim()) ||
    (Array.isArray(nestedErr?.errors) &&
      typeof nestedErr.errors[0]?.field === 'string' &&
      nestedErr.errors[0].field.trim()) ||
    '';

  const field =
    (explicitField ? explicitField.slice(0, 64) : null) ||
    extractFailingFieldFromText(`${code} ${message}`);

  return { status, code, message, field };
}

/**
 * Maps create-checkout failures into safe client responses (never leaking raw merchant text).
 */
export function mapCreateCheckoutErrorToClient(errInfo) {
  const status = errInfo?.status ?? null;
  const upperCode = String(errInfo?.code || '').toUpperCase();
  const lowerMsg = String(errInfo?.message || '').toLowerCase();
  const field = typeof errInfo?.field === 'string' && errInfo.field.trim()
    ? errInfo.field.trim().slice(0, 64)
    : null;
  const lowerField = (field || '').toLowerCase();

  if (
    status === 401 ||
    upperCode === 'UNAUTHORIZED' ||
    lowerMsg.includes('unauthorized') ||
    lowerMsg.includes('invalid api key')
  ) {
    return {
      status: 502,
      code: 'UNAUTHORIZED',
      field,
      error: 'Billing authentication is temporarily unavailable. Please try again shortly.',
    };
  }

  if (
    status === 403 ||
    upperCode === 'MERCHANT_NOT_LIVE' ||
    lowerMsg.includes('not live') ||
    lowerMsg.includes('live mode') ||
    (lowerMsg.includes('merchant') && lowerMsg.includes('verify'))
  ) {
    return {
      status: 502,
      code: 'MERCHANT_NOT_LIVE',
      field,
      error: 'Live card payments are temporarily unavailable. Please try again shortly.',
    };
  }

  if (status === 400 || status === 422) {
    const responseStatus = status === 400 ? 400 : 422;

    if (lowerField.includes('phone') || lowerMsg.includes('phone_number') || lowerMsg.includes('invalid phone')) {
      return {
        status: responseStatus,
        code: upperCode || 'INVALID_PHONE_NUMBER',
        field: field || 'customer.phone_number',
        error: 'Please check your phone number format or leave it blank to enter at payment.',
      };
    }

    if (lowerField.includes('product') || lowerMsg.includes('product_id') || lowerMsg.includes('product_cart')) {
      return {
        status: responseStatus,
        code: upperCode || 'INVALID_PRODUCT',
        field: field || 'product_id',
        error: 'Checkout product configuration could not be verified. Please try again shortly.',
      };
    }

    if (lowerMsg.includes('minimum') || lowerMsg.includes('amount')) {
      return {
        status: responseStatus,
        code: 'AMOUNT_BELOW_MINIMUM',
        field,
        error: 'The checkout total is below the minimum allowed amount for this payment method.',
      };
    }

    if (lowerMsg.includes('payment method') || lowerMsg.includes('noeligiblepaymentmethods')) {
      return {
        status: responseStatus,
        code: 'NO_ELIGIBLE_PAYMENT_METHODS',
        field: field || 'allowed_payment_method_types',
        error: 'No eligible card or UPI payment method is available for the selected country.',
      };
    }

    if (lowerField.includes('discount') || lowerMsg.includes('discount') || lowerMsg.includes('coupon')) {
      return {
        status: responseStatus,
        code: 'INVALID_DISCOUNT_CODE',
        field: field || 'discount_codes',
        error: 'That promo code could not be applied to this checkout session.',
      };
    }

    if (
      lowerField.startsWith('billing_address') ||
      lowerMsg.includes('billing_address') ||
      lowerMsg.includes('zipcode') ||
      lowerMsg.includes('postal') ||
      lowerMsg.includes('country')
    ) {
      return {
        status: responseStatus,
        code: upperCode || 'INVALID_BILLING_ADDRESS',
        field: field || 'billing_address',
        error: 'Please double-check your billing address and country details and try again.',
      };
    }

    return {
      status: responseStatus,
      code: upperCode || `DODO_${responseStatus}`,
      field,
      error: 'Unable to initialize checkout with the provided details. Please try again.',
    };
  }

  return {
    status: 502,
    code: upperCode || 'CHECKOUT_INIT_FAILED',
    field,
    error: 'Unable to initialize checkout. Please try again.',
  };
}

/**
 * Extracts failure diagnostic details from a Dodo payment or webhook payload object.
 * Raw errorMessage is strictly for server-side logs — never send it directly to clients.
 */
export function extractPaymentFailureDetails(obj) {
  if (!obj || typeof obj !== 'object') {
    return {
      paymentId: null,
      status: '',
      errorCode: '',
      errorMessage: '',
      retryAttempt: null,
    };
  }

  const paymentId =
    typeof obj.payment_id === 'string' && obj.payment_id.trim()
      ? obj.payment_id.trim()
      : null;

  const status = typeof obj.status === 'string' ? obj.status.trim().toLowerCase() : '';

  const errorCodeRaw =
    obj.error_code ??
    obj.decline_code ??
    obj.failure_code ??
    obj.error?.code ??
    obj.payment_error?.code ??
    '';
  const errorCode =
    typeof errorCodeRaw === 'string' && errorCodeRaw.trim()
      ? errorCodeRaw.trim().toUpperCase().slice(0, 80)
      : '';

  const errorMessageRaw =
    obj.error_message ??
    obj.failure_reason ??
    obj.decline_reason ??
    obj.error?.message ??
    obj.payment_error?.message ??
    '';
  const errorMessage =
    typeof errorMessageRaw === 'string' && errorMessageRaw.trim()
      ? errorMessageRaw.trim().slice(0, 400)
      : '';

  const retryRaw = obj.retry_attempt ?? obj.attempt_number ?? obj.retry_count ?? null;
  const retryAttempt =
    typeof retryRaw === 'number' && Number.isFinite(retryRaw) ? retryRaw : null;

  return {
    paymentId,
    status,
    errorCode,
    errorMessage,
    retryAttempt,
  };
}
