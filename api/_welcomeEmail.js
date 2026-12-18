import {
  getEmailAdminAuthAndDb,
  getSafeAppOrigin,
  loadEmailAdminConfig,
  rewriteFirebaseActionLink,
  rewriteFirebaseMagicLoginLink,
  sendViaResend,
} from './_firebaseAdmin.js';

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpUrl(rawUrl, fallback) {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function buildDualAccessProWelcomeHtml({
  displayName,
  magicLinkUrl,
  passwordLinkUrl,
  isNewOrGuest,
}) {
  const cleanName = String(displayName || '').trim() || 'Trader';
  const safeMagicUrl = magicLinkUrl ? sanitizeHttpUrl(magicLinkUrl, '') : '';
  const safePasswordUrl = passwordLinkUrl ? sanitizeHttpUrl(passwordLinkUrl, '') : '';

  const introLine = isNewOrGuest
    ? 'Your PipVault Pro account is created and active — every multi-account guardrail, AI coaching tool, and institutional analytics view is unlocked.'
    : 'Your PipVault Pro subscription is active and synced across your trading workspace.';

  const magicButtonHtml = safeMagicUrl
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 12px;">
        <tr>
          <td align="center" style="background-color:#4fd37e;border-radius:14px;">
            <a href="${escapeHtml(safeMagicUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;padding:15px 24px;font-size:15px;font-weight:700;color:#04120a;text-decoration:none;border-radius:14px;text-align:center;">
              1-Click Direct Login (No Password Needed)
            </a>
          </td>
        </tr>
      </table>`
    : '';

  const passwordButtonHtml = safePasswordUrl
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:10px 0 24px;">
        <tr>
          <td align="center" style="background-color:#07100c;border:1px solid rgba(79,211,126,0.45);border-radius:14px;">
            <a href="${escapeHtml(safePasswordUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;padding:13px 24px;font-size:14px;font-weight:600;color:#eef6f1;text-decoration:none;border-radius:14px;text-align:center;">
              Create Your Password
            </a>
          </td>
        </tr>
      </table>`
    : '';

  const fallbackLinksHtml = [
    safeMagicUrl
      ? `<p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#8aa095;">Direct Login Link</p>
         <p style="margin:0 0 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.5;word-break:break-all;color:#cbd5e1;background-color:#07100c;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 12px;">${escapeHtml(safeMagicUrl)}</p>`
      : '',
    safePasswordUrl
      ? `<p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#8aa095;">Create Password Link</p>
         <p style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.5;word-break:break-all;color:#cbd5e1;background-color:#07100c;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 12px;">${escapeHtml(safePasswordUrl)}</p>`
      : '',
  ]
    .filter(Boolean)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to PipVault Pro</title>
</head>
<body style="margin:0;padding:0;background-color:#040a07;color:#eef6f1;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your PipVault Pro account is ready — sign in with 1 click or create your password.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#040a07;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#0d1813;border:1px solid rgba(79,211,126,0.28);border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:26px 32px 20px;border-bottom:1px solid rgba(255,255,255,0.08);">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:21px;font-weight:800;letter-spacing:-0.03em;color:#eef6f1;">
                    PipVault<span style="color:#4fd37e;">.</span>
                  </td>
                  <td align="right" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4fd37e;">
                    PRO ACTIVATED
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:#eef6f1;">
                Welcome to PipVault Pro.
              </h1>
              <p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#eef6f1;font-weight:600;">
                Hey ${escapeHtml(cleanName)},
              </p>
              <p style="margin:0 0 14px;font-size:14.5px;line-height:1.6;color:#cbd5e1;">
                ${escapeHtml(introLine)}
              </p>
              <p style="margin:0 0 6px;font-size:14px;line-height:1.55;color:#8aa095;">
                Choose how you want to sign in below:
              </p>
              ${magicButtonHtml}
              ${passwordButtonHtml}
              ${
                fallbackLinksHtml
                  ? `<div style="margin-top:18px;padding-top:18px;border-top:1px solid rgba(255,255,255,0.08);">
                       <p style="margin:0 0 10px;font-size:12px;color:#8aa095;">If the buttons don&apos;t open, copy and paste a link into your browser:</p>
                       ${fallbackLinksHtml}
                     </div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#07100c;border-top:1px solid rgba(255,255,255,0.07);font-size:12px;line-height:1.55;color:#8aa095;">
              <p style="margin:0 0 6px;">Both links are single-use and expire automatically for your security. You can always manage billing or request a fresh link anytime.</p>
              <p style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#5d7569;">
                PipVault · pipvaultjournal.com · support@pipvaultjournal.com
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendProWelcomeEmail({
  email,
  displayName,
  isNewOrGuest = true,
  adminAuth: passedAuth = null,
  adminConfig: passedConfig = null,
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) {
    return { sent: false, hasMagicLink: false, hasPasswordLink: false, error: 'Missing email address.' };
  }

  if (!process.env.RESEND_API_KEY?.trim()) {
    return {
      sent: false,
      hasMagicLink: false,
      hasPasswordLink: false,
      status: 503,
      error: 'Email service is temporarily unavailable.',
    };
  }

  const config = passedConfig || loadEmailAdminConfig();
  const resolvedAuth = passedAuth || getEmailAdminAuthAndDb(config).auth;
  if (!resolvedAuth) {
    return {
      sent: false,
      hasMagicLink: false,
      hasPasswordLink: false,
      status: 503,
      error: 'Authentication service is unavailable.',
    };
  }

  const origin = getSafeAppOrigin();
  let magicLinkUrl = '';
  let passwordLinkUrl = '';

  try {
    const rawMagicLink = await resolvedAuth.generateSignInWithEmailLink(cleanEmail, {
      url: `${origin}/auth/magic-login?email=${encodeURIComponent(cleanEmail)}&from=checkout`,
      handleCodeInApp: true,
    });
    magicLinkUrl = rewriteFirebaseMagicLoginLink(rawMagicLink, cleanEmail, config.apiKey, origin, {
      from: 'checkout',
    });
  } catch (err) {
    console.warn(
      '[api/_welcomeEmail] Failed generating magic login link:',
      err instanceof Error ? err.message : String(err)
    );
  }

  try {
    const rawPasswordLink = await resolvedAuth.generatePasswordResetLink(cleanEmail, {
      url: `${origin}/login?email=${encodeURIComponent(cleanEmail)}&mode=password-created`,
      handleCodeInApp: true,
    });
    passwordLinkUrl = rewriteFirebaseActionLink(rawPasswordLink, origin);
  } catch (err) {
    console.warn(
      '[api/_welcomeEmail] Failed generating create-password link:',
      err instanceof Error ? err.message : String(err)
    );
  }

  if (!magicLinkUrl && !passwordLinkUrl) {
    return {
      sent: false,
      hasMagicLink: false,
      hasPasswordLink: false,
      status: 502,
      error: 'Unable to generate sign-in links right now.',
    };
  }

  try {
    const html = buildDualAccessProWelcomeHtml({
      displayName: displayName || cleanEmail.split('@')[0] || 'Trader',
      magicLinkUrl,
      passwordLinkUrl,
      isNewOrGuest,
    });

    const sendRes = await sendViaResend({
      to: cleanEmail,
      subject: 'Welcome to PipVault Pro — Choose How You Want to Sign In',
      html,
    });

    if (!sendRes.sent) {
      return {
        sent: false,
        hasMagicLink: Boolean(magicLinkUrl),
        hasPasswordLink: Boolean(passwordLinkUrl),
        status: sendRes.status || 502,
        error: sendRes.reason || 'Failed to deliver welcome email.',
      };
    }

    return {
      sent: true,
      hasMagicLink: Boolean(magicLinkUrl),
      hasPasswordLink: Boolean(passwordLinkUrl),
    };
  } catch (err) {
    return {
      sent: false,
      hasMagicLink: Boolean(magicLinkUrl),
      hasPasswordLink: Boolean(passwordLinkUrl),
      status: 502,
      error: err instanceof Error ? err.message : 'Failed sending welcome email.',
    };
  }
}
