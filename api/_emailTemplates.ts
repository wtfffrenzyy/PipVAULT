function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpsUrl(rawUrl: string, fallback: string): string {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function renderObsidianEmailLayout(params: {
  preheader: string;
  eyebrow: string;
  headline: string;
  greeting: string;
  bodyParagraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}): string {
  const safeCtaUrl = sanitizeHttpsUrl(params.ctaUrl, 'https://www.pipvaultjournal.com/app');
  const escapedCtaHref = escapeHtml(safeCtaUrl);
  const paragraphsHtml = params.bodyParagraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#9CA3AF;">${escapeHtml(p)}</p>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.headline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#060908;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#060908;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#0D1210;border:1px solid rgba(255,255,255,0.09);border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px;border-bottom:1px solid rgba(255,255,255,0.07);">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">
                    PipVault<span style="color:#10B981;">.</span>
                  </td>
                  <td align="right" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#10B981;">
                    ${escapeHtml(params.eyebrow)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;">
                ${escapeHtml(params.headline)}
              </h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#E2E8F0;font-weight:600;">
                ${escapeHtml(params.greeting)}
              </p>
              ${paragraphsHtml}
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:28px 0 24px;">
                <tr>
                  <td align="center" style="background-color:#10B981;border-radius:12px;">
                    <a href="${escapedCtaHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#052E16;text-decoration:none;border-radius:12px;">
                      ${escapeHtml(params.ctaLabel)}
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#64748B;">
                If the button doesn't open, copy and paste this link:
              </p>
              <p style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.5;word-break:break-all;color:#94A3B8;background-color:#070A09;border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:10px 12px;">
                ${escapeHtml(safeCtaUrl)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#090D0B;border-top:1px solid rgba(255,255,255,0.06);font-size:12px;line-height:1.5;color:#64748B;">
              <p style="margin:0 0 6px;">${escapeHtml(params.footnote)}</p>
              <p style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#475569;">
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

export function buildWelcomeEmailHtml(params: {
  displayName?: string;
  dashboardUrl?: string;
}): string {
  const cleanName = (params.displayName || '').trim() || 'Trader';
  return renderObsidianEmailLayout({
    preheader: 'Your PipVault trading workspace is ready. Create your first account and log your edge.',
    eyebrow: 'Workspace Ready',
    headline: 'Welcome to PipVault.',
    greeting: `Hey ${cleanName},`,
    bodyParagraphs: [
      'Your institutional-grade trading journal, prop firm guardrail desk, and VaultRoom study studio are initialized and synced.',
      'Start by creating a Live, Personal, or Market-First Preloaded Prop Firm account (Forex, Futures, or Crypto), then log or import your executions to unlock live equity curves and PipSurgeon coaching.',
    ],
    ctaLabel: 'Open PipVault Workspace',
    ctaUrl: params.dashboardUrl || 'https://www.pipvaultjournal.com/app',
    footnote: 'Questions or broker-sync feedback? Reply directly or write to support@pipvaultjournal.com.',
  });
}

export function buildVerificationEmailHtml(params: {
  displayName?: string;
  actionUrl: string;
}): string {
  const cleanName = (params.displayName || '').trim() || 'Trader';
  return renderObsidianEmailLayout({
    preheader: 'Verify your PipVault email address to secure your account.',
    eyebrow: 'Verify Email',
    headline: 'Confirm your email address',
    greeting: `Hey ${cleanName},`,
    bodyParagraphs: [
      'Tap the button below to verify this email address on your PipVault account and keep account recovery active.',
    ],
    ctaLabel: 'Verify Email Address',
    ctaUrl: params.actionUrl,
    footnote: "Didn't create a PipVault account? You can safely ignore this message.",
  });
}

export function buildPasswordResetEmailHtml(params: {
  displayName?: string;
  actionUrl: string;
}): string {
  const cleanName = (params.displayName || '').trim() || 'Trader';
  return renderObsidianEmailLayout({
    preheader: 'Reset your PipVault password securely.',
    eyebrow: 'Security Action',
    headline: 'Reset your password',
    greeting: `Hey ${cleanName},`,
    bodyParagraphs: [
      'We received a request to reset the password for your PipVault trading journal. Use the secure button below to choose a new password.',
      'For your protection, this one-time link expires automatically after a short window.',
    ],
    ctaLabel: 'Set New Password',
    ctaUrl: params.actionUrl,
    footnote: "If you didn't request a password reset, you can safely ignore this email — your password has not been changed.",
  });
}

export function buildProMagicLoginEmailHtml(params: {
  displayName?: string;
  magicLoginUrl: string;
}): string {
  const cleanName = (params.displayName || '').trim() || 'Trader';
  return renderObsidianEmailLayout({
    preheader: 'Your PipVault Pro account is active — open your workspace in 1 click without a password.',
    eyebrow: 'PipVault Pro Active',
    headline: 'Welcome to PipVault Pro.',
    greeting: `Hey ${cleanName},`,
    bodyParagraphs: [
      'Your PipVault Pro subscription is active and your institutional workspace is unlocked across all multi-account guardrails, AI coaching, and analytics.',
      'Tap the button below for instant 1-click sign-in — no password required. Once inside, you can also add a password anytime under Settings if you want.',
    ],
    ctaLabel: 'Open PipVault Pro (No Password Needed)',
    ctaUrl: params.magicLoginUrl,
    footnote: 'For your security, this direct sign-in link works once and expires automatically. Need help? Write to support@pipvaultjournal.com.',
  });
}
