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
  'product_cart.product_id',
  'product_cart',
  'product_id',
  'allowed_payment_method_types',
  'billing_currency',
  'feature_flags.allow_phone_number_collection',
  'feature_flags.single_page',
  'feature_flags.allow_discount_code',
  'feature_flags.allow_currency_selection',
  'feature_flags',
  'customization.theme_config',
  'customization.theme',
  'customization.show_order_details',
  'customization',
  'metadata',
  'return_url',
  'cancel_url',
  'confirm',
];

const IGNORED_DOT_SUFFIXES = new Set([
  'com',
  'org',
  'net',
  'io',
  'dev',
  'app',
  'co',
  'in',
  'js',
  'ts',
  'json',
  'html',
  'css',
]);

function safeJsonString(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

/**
 * Redacts API keys, emails, phone digits, and quoted user values from an error string
 * so server logs and client reasons remain diagnostic without leaking secrets or PII.
 */
export function sanitizeErrorReason(rawMessage, maxLen = 140) {
  let text = String(rawMessage || '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!text) return '';

  // Redact API keys, bearer tokens, and secret-like prefixes
  text = text.replace(/dodo_(?:test|live)_[a-zA-Z0-9_-]+/gi, '[redacted]');
  text = text.replace(/Bearer\s+[a-zA-Z0-9._\-]+/gi, 'Bearer [redacted]');
  text = text.replace(/pv_(?:live|mt5)_[a-zA-Z0-9_-]+/gi, '[redacted]');

  // Redact email addresses
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]');

  // Redact quoted values tied to personal/address/secret fields
  text = text.replace(
    /\b(street|address|phone|phone_number|email|name|zip|zipcode|postal|postal_code|city|state|token|key|secret|value)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi,
    '$1=[redacted]'
  );

  // Redact phone-like digit sequences and long numeric tokens (6+ digits)
  text = text.replace(/\+?\d[\d\s\-().]{5,}\d/g, '[redacted]');
  text = text.replace(/\b\d{6,}\b/g, '[redacted]');

  // Redact long single/double-quoted strings that may contain street addresses or user text
  text = text.replace(/"([^"]{20,})"/g, '"[redacted]"');
  text = text.replace(/'([^']{20,})'/g, "'[redacted]'");

  text = text.replace(/\s+/g, ' ').trim();
  if (text.length > maxLen) {
    text = `${text.slice(0, maxLen - 3).trim()}...`;
  }
  return text;
}

function extractFailingFieldFromText(text) {
  const lower = String(text || '').toLowerCase();
  if (!lower) return null;

  // Normalize array indices like product_cart[0].product_id -> product_cart.product_id
  const normalized = lower.replace(/\[\d+\]/g, '');

  for (const field of KNOWN_CHECKOUT_FIELDS) {
    if (normalized.includes(field)) return field;
  }

  // Match explicit "missing/unknown/invalid field `foo`" patterns
  const explicitPattern = normalized.match(
    /(?:missing|unknown|invalid|required|unexpected)\s+(?:field|param|parameter)\s+[`'"]([a-z][a-z0-9_.]*)[`'"]/
  );
  if (explicitPattern && explicitPattern[1]) {
    return explicitPattern[1].slice(0, 64);
  }

  // Fallback dotted field name match while ignoring domain names like dodopayments.com
  const dottedMatches = normalized.matchAll(/\b([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)\b/g);
  for (const match of dottedMatches) {
    const candidate = match[1];
    const lastPart = candidate.split('.').pop() || '';
    if (candidate && !IGNORED_DOT_SUFFIXES.has(lastPart)) {
      return candidate.slice(0, 64);
    }
  }

  return null;
}

export function extractDodoErrorInfo(err) {
  const statusCandidate = err?.status ?? err?.statusCode ?? err?.response?.status;
  const status = typeof statusCandidate === 'number' && Number.isFinite(statusCandidate)
    ? statusCandidate
    : null;

  const nestedErr = err?.error && typeof err.error === 'object' ? err.error : null;
  const nestedData = err?.data && typeof err.data === 'object' ? err.data : null;

  const codeCandidate =
    nestedErr?.code ??
    nestedErr?.error_code ??
    nestedErr?.type ??
    nestedData?.code ??
    nestedData?.error_code ??
    err?.code ??
    '';
  let code = typeof codeCandidate === 'string' ? codeCandidate.trim().slice(0, 80) : '';

  const messageCandidate =
    (typeof nestedErr?.message === 'string' && nestedErr.message.trim()) ||
    (typeof nestedData?.message === 'string' && nestedData.message.trim()) ||
    (typeof err?.message === 'string' && err.message.trim()) ||
    (typeof err?.error === 'string' && err.error.trim()) ||
    (typeof err?.data === 'string' && err.data.trim()) ||
    'Unknown Dodo Payments error.';
  const rawMessage = messageCandidate.trim().slice(0, 600);
  const message = sanitizeErrorReason(rawMessage, 400) || 'Unknown Dodo Payments error.';
  const reason = sanitizeErrorReason(rawMessage, 140) || '';

  const rawSearchText = [
    err?.message,
    nestedErr?.message,
    nestedData?.message,
    safeJsonString(err?.error),
    safeJsonString(err?.data),
  ]
    .filter(Boolean)
    .join(' ');

  if (!code && /INVALID_REQUEST_PARAMETERS/i.test(rawSearchText)) {
    code = 'INVALID_REQUEST_PARAMETERS';
  }

  const explicitField =
    (typeof nestedErr?.field === 'string' && nestedErr.field.trim()) ||
    (typeof nestedErr?.param === 'string' && nestedErr.param.trim()) ||
    (typeof nestedData?.field === 'string' && nestedData.field.trim()) ||
    (typeof nestedData?.param === 'string' && nestedData.param.trim()) ||
    (Array.isArray(nestedErr?.errors) &&
      typeof nestedErr.errors[0]?.field === 'string' &&
      nestedErr.errors[0].field.trim()) ||
    (Array.isArray(nestedErr?.details) &&
      typeof nestedErr.details[0]?.field === 'string' &&
      nestedErr.details[0].field.trim()) ||
    (Array.isArray(nestedData?.errors) &&
      typeof nestedData.errors[0]?.field === 'string' &&
      nestedData.errors[0].field.trim()) ||
    '';

  const field =
    (explicitField ? explicitField.slice(0, 64) : null) ||
    extractFailingFieldFromText(`${code} ${rawMessage} ${rawSearchText}`);

  return { status, code, message, field, reason };
}

/**
 * Maps create-checkout failures into safe client responses (never leaking secrets or PII).
 */
export function mapCreateCheckoutErrorToClient(errInfo) {
  const status = errInfo?.status ?? null;
  const upperCode = String(errInfo?.code || '').toUpperCase();
  const lowerMsg = String(errInfo?.message || '').toLowerCase();
  const field = typeof errInfo?.field === 'string' && errInfo.field.trim()
    ? errInfo.field.trim().slice(0, 64)
    : null;
  const lowerField = (field || '').toLowerCase();
  const safeReason = errInfo?.reason ? sanitizeErrorReason(errInfo.reason, 140) : null;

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
      reason: null,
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
      reason: null,
      error: 'Live card payments are temporarily unavailable. Please try again shortly.',
    };
  }

  if (status === 400 || status === 422) {
    const responseStatus = status === 400 ? 400 : 422;

    // Infer the most accurate failing field without swallowing Dodo's error code
    let resolvedField = field;
    if (!resolvedField) {
      if (lowerMsg.includes('phone_number') || lowerMsg.includes('invalid phone')) {
        resolvedField = 'customer.phone_number';
      } else if (lowerMsg.includes('product_cart')) {
        resolvedField = 'product_cart';
      } else if (lowerMsg.includes('product_id')) {
        resolvedField = 'product_id';
      } else if (lowerMsg.includes('discount_codes') || lowerMsg.includes('discount') || lowerMsg.includes('coupon')) {
        resolvedField = 'discount_codes';
      } else if (lowerMsg.includes('payment method') || lowerMsg.includes('allowed_payment_method_types') || lowerMsg.includes('noeligiblepaymentmethods')) {
        resolvedField = 'allowed_payment_method_types';
      } else if (lowerMsg.includes('billing_address') || lowerMsg.includes('zipcode') || lowerMsg.includes('postal')) {
        resolvedField = 'billing_address';
      }
    }

    // Preserve INVALID_REQUEST_PARAMETERS and exact failing field/reason (never swallow discount_codes/product_id/etc.)
    if (upperCode === 'INVALID_REQUEST_PARAMETERS') {
      return {
        status: responseStatus,
        code: 'INVALID_REQUEST_PARAMETERS',
        field: resolvedField,
        reason: safeReason,
        error: 'Unable to initialize checkout with the provided details.',
      };
    }

    if (lowerField.includes('phone') || lowerMsg.includes('phone_number') || lowerMsg.includes('invalid phone')) {
      return {
        status: responseStatus,
        code: upperCode || 'INVALID_PHONE_NUMBER',
        field: resolvedField || 'customer.phone_number',
        reason: safeReason,
        error: 'Unable to initialize checkout with the provided details.',
      };
    }

    if (lowerField.includes('product') || lowerMsg.includes('product_id') || lowerMsg.includes('product_cart')) {
      return {
        status: responseStatus,
        code: upperCode || 'INVALID_PRODUCT',
        field: resolvedField || 'product_id',
        reason: safeReason,
        error: 'Unable to initialize checkout with the provided details.',
      };
    }

    if (lowerField.includes('discount') || lowerMsg.includes('discount') || lowerMsg.includes('coupon')) {
      return {
        status: responseStatus,
        code: upperCode || 'INVALID_DISCOUNT_CODE',
        field: resolvedField || 'discount_codes',
        reason: safeReason,
        error: 'Unable to initialize checkout with the provided details.',
      };
    }

    if (lowerMsg.includes('minimum') || lowerMsg.includes('amount')) {
      return {
        status: responseStatus,
        code: upperCode || 'AMOUNT_BELOW_MINIMUM',
        field: resolvedField,
        reason: safeReason,
        error: 'The checkout total is below the minimum allowed amount for this payment method.',
      };
    }

    if (lowerMsg.includes('payment method') || lowerMsg.includes('noeligiblepaymentmethods')) {
      return {
        status: responseStatus,
        code: upperCode || 'NO_ELIGIBLE_PAYMENT_METHODS',
        field: resolvedField || 'allowed_payment_method_types',
        reason: safeReason,
        error: 'No eligible card or UPI payment method is available for the selected country.',
      };
    }

    return {
      status: responseStatus,
      code: upperCode || `DODO_${responseStatus}`,
      field: resolvedField,
      reason: safeReason,
      error: 'Unable to initialize checkout with the provided details.',
    };
  }

  return {
    status: 502,
    code: upperCode || 'CHECKOUT_INIT_FAILED',
    field,
    reason: safeReason,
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
