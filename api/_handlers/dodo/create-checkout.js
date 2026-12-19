import DodoPayments from 'dodopayments';
import {
  extractBearerToken,
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  verifyCallerToken,
} from '../../_firebaseAdmin.js';
import {
  buildSafeCheckoutOrigin,
  extractDodoErrorInfo,
  mapCreateCheckoutErrorToClient,
  resolveDodoEnvironment,
  sanitizeErrorReason,
} from './_helpers.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_COUNTRY_REGEX = /^[A-Z]{2}$/;
const E164_PHONE_REGEX = /^\+\d{7,15}$/;
const DISCOUNT_CODE_REGEX = /^[A-Z0-9_-]+$/;

function cleanString(value, maxLen = 160) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[\r\n\t]+/g, ' ').slice(0, maxLen);
}

const TEN_DIGIT_REGEX = /^\d{10}$/;

function normalizePhoneE164(raw, country = '') {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  let compact = trimmed.replace(/[\s\-().]/g, '');
  if (!compact) return '';

  if (compact.startsWith('00')) {
    compact = `+${compact.slice(2)}`;
  }

  // Reject any unexpected non-digit characters after optional leading '+'
  if (!/^\+?\d+$/.test(compact)) return '';

  const upperCountry = String(country || '').trim().toUpperCase();
  const hasPlus = compact.startsWith('+');
  const digits = hasPlus ? compact.slice(1) : compact;
  if (!digits) return '';

  if (upperCountry === 'IN') {
    // Allow valid non-India international numbers entered with an explicit country code
    if (hasPlus && !digits.startsWith('91')) {
      const intl = `+${digits}`;
      return E164_PHONE_REGEX.test(intl) ? intl : '';
    }

    let inDigits = digits;
    if (inDigits.length === 14 && inDigits.startsWith('9191')) {
      inDigits = inDigits.slice(2);
    } else if (inDigits.length === 13 && inDigits.startsWith('910')) {
      inDigits = `91${inDigits.slice(3)}`;
    }

    if (inDigits.length === 12 && inDigits.startsWith('91')) {
      inDigits = inDigits.slice(2);
    } else if (inDigits.length === 11 && inDigits.startsWith('0')) {
      inDigits = inDigits.slice(1);
    }

    return TEN_DIGIT_REGEX.test(inDigits) ? `+91${inDigits}` : '';
  }

  if (!hasPlus) return '';
  const candidate = `+${digits}`;
  return E164_PHONE_REGEX.test(candidate) ? candidate : '';
}

function getRawErrorSearchText(err) {
  let errorJson = '';
  try {
    errorJson = JSON.stringify(err?.error ?? '');
  } catch {
    errorJson = '';
  }
  let dataJson = '';
  try {
    dataJson = JSON.stringify(err?.data ?? '');
  } catch {
    dataJson = '';
  }
  return [
    typeof err?.message === 'string' ? err.message : '',
    typeof err?.error?.message === 'string' ? err.error.message : '',
    typeof err?.data?.message === 'string' ? err.data.message : '',
    errorJson,
    dataJson,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function getPayloadBooleanFlags(payload) {
  if (!payload || typeof payload !== 'object') return {};
  const customer = payload.customer && typeof payload.customer === 'object' ? payload.customer : {};
  const billing =
    payload.billing_address && typeof payload.billing_address === 'object'
      ? payload.billing_address
      : {};
  return {
    payloadKeys: Object.keys(payload),
    billingAddressKeys: Object.keys(billing),
    hasProductCart: Array.isArray(payload.product_cart) && payload.product_cart.length > 0,
    hasCustomerEmail: Boolean(customer.email),
    hasCustomerName: Boolean(customer.name),
    hasPhoneNumber: Boolean(customer.phone_number),
    hasBillingAddress: Object.keys(billing).length > 0,
    hasBillingCountry: Boolean(billing.country),
    hasBillingStreet: Boolean(billing.street),
    hasBillingCity: Boolean(billing.city),
    hasBillingState: Boolean(billing.state),
    hasBillingZipcode: Boolean(billing.zipcode),
    hasDiscountCodes: Array.isArray(payload.discount_codes) && payload.discount_codes.length > 0,
    hasBillingCurrency: Boolean(payload.billing_currency),
    hasAllowedPaymentMethodTypes:
      Array.isArray(payload.allowed_payment_method_types) &&
      payload.allowed_payment_method_types.length > 0,
    hasFeatureFlags: Boolean(payload.feature_flags),
    hasMetadata: Boolean(payload.metadata),
    hasReturnUrl: Boolean(payload.return_url),
    hasCancelUrl: Boolean(payload.cancel_url),
    hasCustomization: Boolean(payload.customization),
  };
}

function isPhoneValidationError(errInfo, rawErr = null) {
  if (!errInfo || (errInfo.status !== 400 && errInfo.status !== 422)) return false;
  const rawSearch = rawErr ? getRawErrorSearchText(rawErr) : '';
  const combined = `${errInfo.code || ''} ${errInfo.field || ''} ${errInfo.message || ''} ${rawSearch}`.toLowerCase();
  return (
    combined.includes('customer.phone_number') ||
    combined.includes('phone_number') ||
    combined.includes('invalid phone')
  );
}

function isNonCountryBillingAddressError(errInfo, rawErr = null) {
  if (!errInfo || (errInfo.status !== 400 && errInfo.status !== 422)) return false;
  const field = String(errInfo.field || '').toLowerCase();
  const rawSearch = rawErr ? getRawErrorSearchText(rawErr) : '';
  const combined = `${field} ${errInfo.message || ''} ${rawSearch}`.toLowerCase();

  if (field === 'billing_address.country') return false;
  if (
    field === 'billing_address.street' ||
    field === 'billing_address.city' ||
    field === 'billing_address.state' ||
    field === 'billing_address.zipcode' ||
    field === 'billing_address.zip' ||
    field === 'billing_address.postal_code' ||
    field === 'billing_address'
  ) {
    return true;
  }

  const mentionsNonCountrySubfield =
    combined.includes('billing_address.street') ||
    combined.includes('billing_address.city') ||
    combined.includes('billing_address.state') ||
    combined.includes('billing_address.zipcode') ||
    combined.includes('billing_address.zip') ||
    combined.includes('billing_address.postal_code') ||
    combined.includes('zipcode') ||
    combined.includes('postal_code');
  if (mentionsNonCountrySubfield) return true;

  return combined.includes('billing_address') && !combined.includes('billing_address.country');
}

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

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const config = loadEmailAdminConfig();
  const token = extractBearerToken(req.headers);
  let caller = null;
  if (token) {
    caller = await verifyCallerToken(token, config).catch(() => null);
  }

  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  const proProductId = process.env.DODO_PRO_PRODUCT_ID?.trim();
  if (!apiKey || !proProductId) {
    res.status(503).json({ error: 'Billing is not configured yet. Please check back shortly.' });
    return;
  }

  const body = await parseJsonBody(req);
  const fullNameInput = cleanString(body?.fullName, 120);
  const emailInput = cleanString(body?.email, 160).toLowerCase();
  const phoneInput = cleanString(body?.phoneNumber, 32);
  const street = cleanString(body?.street, 200);
  const city = cleanString(body?.city, 100);
  const state = cleanString(body?.state, 100);
  const country = cleanString(body?.country, 4).toUpperCase();
  const zipcode = cleanString(body?.zipcode, 24);
  const rawDiscountCode = cleanString(body?.discountCode, 40).toUpperCase();

  if (
    rawDiscountCode &&
    (rawDiscountCode.length < 3 ||
      rawDiscountCode.length > 16 ||
      !DISCOUNT_CODE_REGEX.test(rawDiscountCode))
  ) {
    res.status(400).json({
      error: 'Unable to initialize checkout with the provided details.',
      code: 'INVALID_REQUEST_PARAMETERS',
      field: 'discount_codes',
      reason: 'Discount code format is invalid.',
      status: 400,
    });
    return;
  }
  const appliedDiscountCode = rawDiscountCode || '';

  if (!country || !ISO_COUNTRY_REGEX.test(country)) {
    res.status(400).json({ error: 'Please select a valid 2-letter ISO country code.' });
    return;
  }

  if (!fullNameInput || !emailInput || !EMAIL_REGEX.test(emailInput)) {
    res.status(400).json({ error: 'Please provide a valid full name and email address.' });
    return;
  }

  if (!street || !city || !state || !zipcode) {
    res.status(400).json({ error: 'Please complete all required billing address fields.' });
    return;
  }

  const formattedPhone = phoneInput ? normalizePhoneE164(phoneInput, country) : '';
  const phoneNormalized = Boolean(formattedPhone);
  if (phoneInput && !formattedPhone) {
    console.warn('[api/dodo/create-checkout] Omitting invalid phone_number from checkout payload:', {
      country,
      phoneNormalized: false,
      phoneLength: phoneInput.length,
    });
  }

  const dodoEnv = resolveDodoEnvironment(apiKey);

  let customerEmail = emailInput || caller?.email || '';
  let customerName = fullNameInput || caller?.displayName || '';

  if (caller?.uid && (!customerEmail || !customerName)) {
    try {
      const { db } = getEmailAdminAuthAndDb(config);
      if (db) {
        const snap = await db.collection('users').doc(caller.uid).get();
        if (snap.exists) {
          const data = snap.data();
          if (!customerEmail && typeof data?.email === 'string') {
            customerEmail = data.email.trim().toLowerCase();
          }
          if (!customerName && typeof data?.displayName === 'string') {
            customerName = data.displayName.trim();
          }
        }
      }
    } catch {
      // Non-fatal; proceed with validated request values
    }
  }

  const finalEmail = (customerEmail || emailInput).trim().toLowerCase();
  const finalName = (customerName || fullNameInput || finalEmail).trim();
  const appOrigin = buildSafeCheckoutOrigin(req, getSafeAppOrigin);
  const isIndia = country === 'IN';
  const isGuestCheckout = !caller?.uid;
  const allowedPaymentMethodTypes = isIndia
    ? ['credit', 'debit', 'upi_intent']
    : ['credit', 'debit'];
  const returnUrl = `${appOrigin}/checkout?checkout_return=1&returned=1&email=${encodeURIComponent(finalEmail)}`;
  const cancelUrl = `${appOrigin}/checkout?cancelled=1`;

  const billingAddress = {
    country,
    ...(street ? { street } : {}),
    ...(city ? { city } : {}),
    ...(state ? { state } : {}),
    ...(zipcode ? { zipcode } : {}),
  };

  let sessionPayload = null;

  try {
    const client = new DodoPayments({
      bearerToken: apiKey,
      environment: dodoEnv.environment,
    });

    sessionPayload = {
      product_cart: [
        {
          product_id: proProductId,
          quantity: 1,
        },
      ],
      customer: {
        email: finalEmail,
        name: finalName,
        ...(formattedPhone ? { phone_number: formattedPhone } : {}),
      },
      billing_address: billingAddress,
      ...(appliedDiscountCode ? { discount_codes: [appliedDiscountCode] } : {}),
      feature_flags: {
        single_page: true,
        allow_discount_code: true,
        allow_currency_selection: false,
        allow_phone_number_collection: true,
      },
      ...(isIndia
        ? {
            billing_currency: 'INR',
            allowed_payment_method_types: allowedPaymentMethodTypes,
          }
        : {
            allowed_payment_method_types: allowedPaymentMethodTypes,
          }),
      metadata: {
        ...(caller?.uid ? { firebaseUid: caller.uid } : {}),
        buyerEmail: finalEmail,
        buyerName: finalName,
        isGuest: isGuestCheckout ? 'true' : 'false',
        discountCode: appliedDiscountCode,
        plan: 'pro',
      },
      return_url: returnUrl,
      cancel_url: cancelUrl,
      customization: {
        theme: 'dark',
        show_order_details: true,
        theme_config: {
          dark: {
            bg_primary: '#040a07',
            bg_secondary: '#0d1813',
            border_primary: 'rgba(255,255,255,0.12)',
            text_primary: '#eef6f1',
            text_secondary: '#8aa095',
            button_primary: '#4fd37e',
            button_primary_hover: '#86f0be',
            button_text_primary: '#04120a',
          },
          radius: '16px',
        },
      },
    };

    // Note: Keep discounted INR/USD subscription charges above Dodo's minimum (₹5 INR / $1 USD equiv).
    console.info('[api/dodo/create-checkout] Creating checkout session:', {
      mode: dodoEnv.mode,
      environment: dodoEnv.environment,
      keyPrefix: dodoEnv.keyPrefix,
      productId: proProductId,
      country,
      billingCurrency: isIndia ? 'INR' : 'default',
      allowedPaymentMethodTypes,
      discountCode: appliedDiscountCode || null,
      hasPhoneNumber: phoneNormalized,
      phoneNormalized,
      phoneLength: phoneInput.length,
      billingAddressKeys: Object.keys(sessionPayload.billing_address),
      hasStreet: Boolean(street),
      hasCity: Boolean(city),
      hasState: Boolean(state),
      hasZipcode: Boolean(zipcode),
      isGuestCheckout,
      returnOrigin: appOrigin,
    });

    let session;
    let retriedPhoneOmitted = false;
    let retriedMinimalBillingAddress = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        session = await client.checkoutSessions.create(sessionPayload);
        break;
      } catch (createErr) {
        const createErrInfo = extractDodoErrorInfo(createErr);

        if (
          !retriedPhoneOmitted &&
          isPhoneValidationError(createErrInfo, createErr) &&
          sessionPayload?.customer &&
          Object.prototype.hasOwnProperty.call(sessionPayload.customer, 'phone_number')
        ) {
          retriedPhoneOmitted = true;
          console.warn('[api/dodo/create-checkout] Retrying without phone_number', {
            mode: dodoEnv.mode,
            environment: dodoEnv.environment,
            status: createErrInfo.status,
            code: createErrInfo.code || null,
            field: createErrInfo.field || 'customer.phone_number',
            country,
            phoneNormalized,
            phoneLength: phoneInput.length,
          });
          delete sessionPayload.customer.phone_number;
          sessionPayload.feature_flags.allow_phone_number_collection = true;
          continue;
        }

        if (
          !retriedMinimalBillingAddress &&
          isNonCountryBillingAddressError(createErrInfo, createErr) &&
          Object.keys(sessionPayload.billing_address).length > 1
        ) {
          retriedMinimalBillingAddress = true;
          console.warn('[api/dodo/create-checkout] Retrying with minimal billing_address', {
            mode: dodoEnv.mode,
            environment: dodoEnv.environment,
            status: createErrInfo.status,
            code: createErrInfo.code || null,
            failingField: createErrInfo.field || 'billing_address',
            previousKeys: Object.keys(sessionPayload.billing_address),
            country,
          });
          sessionPayload.billing_address = { country };
          continue;
        }

        throw createErr;
      }
    }

    if (!session?.checkout_url) {
      console.error('[api/dodo/create-checkout] Dodo returned session without checkout_url:', {
        mode: dodoEnv.mode,
        sessionId: session?.session_id || null,
      });
      res.status(502).json({
        code: 'MISSING_CHECKOUT_URL',
        field: null,
        status: 502,
        error: 'Unable to start checkout session.',
      });
      return;
    }

    res.status(200).json({
      checkout_url: session.checkout_url,
      session_id: session.session_id,
      checkoutUrl: session.checkout_url,
      sessionId: session.session_id,
      mode: dodoEnv.mode,
    });
  } catch (err) {
    const errInfo = extractDodoErrorInfo(err);
    const fullSafeErrorMessage = sanitizeErrorReason(
      errInfo.message || getRawErrorSearchText(err),
      400
    );
    console.error('[api/dodo/create-checkout] Checkout session error:', {
      mode: dodoEnv.mode,
      environment: dodoEnv.environment,
      status: errInfo.status,
      code: errInfo.code || null,
      field: errInfo.field || null,
      message: fullSafeErrorMessage,
      country,
      billingCurrency: isIndia ? 'INR' : 'default',
      allowedPaymentMethodTypes,
      ...getPayloadBooleanFlags(sessionPayload),
    });
    const safeError = mapCreateCheckoutErrorToClient(errInfo);
    res.status(safeError.status).json({
      error: safeError.error,
      code: safeError.code,
      field: safeError.field || null,
      reason: safeError.reason || null,
      status: safeError.status,
    });
  }
}
