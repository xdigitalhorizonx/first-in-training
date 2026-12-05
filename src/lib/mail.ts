// Transactional email through Resend (https://resend.com/docs/api-reference/emails/send-email).
import { env, configured } from './env';

const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function layout(title: string, bodyHtml: string) {
  return `<!doctype html><html><body style="margin:0;background:#f2efe9;font-family:Arial,Helvetica,sans-serif;color:#242120">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff" cellpadding="0" cellspacing="0">
<tr><td style="background:#242120;padding:20px 28px;color:#ffffff;font-weight:900;font-size:22px;letter-spacing:2px">F.I.T.<span style="display:block;font-size:11px;letter-spacing:3px;font-weight:600;color:#c9c3b8">FIRST IN TRAINING</span></td></tr>
<tr><td style="height:4px;background:#c4231a"></td></tr>
<tr><td style="padding:28px">
<h1 style="font-size:22px;margin:0 0 16px;text-transform:uppercase">${esc(title)}</h1>
${bodyHtml}
</td></tr>
<tr><td style="padding:18px 28px;font-size:12px;color:#6b665e;border-top:1px solid #e6e1d8">First in Training (F.I.T.) · Las Vegas, NV · <a href="mailto:${esc(env.mailReplyTo())}" style="color:#6b665e">${esc(env.mailReplyTo())}</a></td></tr>
</table></td></tr></table></body></html>`;
}

const button = (href: string, label: string) =>
  `<p style="margin:24px 0"><a href="${esc(href)}" style="background:#c4231a;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;display:inline-block;text-transform:uppercase;letter-spacing:1px">${esc(label)}</a></p>
<p style="font-size:12px;color:#6b665e">Button not working? Paste this link into your browser:<br><span style="word-break:break-all">${esc(href)}</span></p>`;

export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (!configured.resend()) {
    console.warn('[mail] RESEND_API_KEY missing; not sent:', subject, '->', to);
    return { sent: false, reason: 'Email is not connected yet.' };
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.resendKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.mailFrom(), to: [to], reply_to: env.mailReplyTo(), subject, html, text }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => '');
    console.error('[mail] Resend failed', r.status, detail);
    return { sent: false, reason: `Email failed (${r.status}).` };
  }
  return { sent: true, id: ((await r.json()) as any).id as string };
}

export const mails = {
  welcome: (to: string, name: string) => sendMail(to, 'Welcome to F.I.T.',
    layout('Welcome to F.I.T.', `<p>Hi ${esc(name || 'there')},</p><p>Your F.I.T. account is ready. Use it to book group sessions, manage your membership and keep your EMS and fire certifications in one place.</p>${button(env.siteUrl() + '/account', 'Open my account')}<p>See you at training.</p>`),
    `Hi ${name || 'there'},\n\nYour F.I.T. account is ready: ${env.siteUrl()}/account\n\nSee you at training.`),

  reset: (to: string, link: string) => sendMail(to, 'Reset your F.I.T. password',
    layout('Reset your password', `<p>Someone asked to reset the password for this F.I.T. account. If it was you, choose a new one below. The link works once and expires in 1 hour.</p>${button(link, 'Choose a new password')}<p>If you didn't ask for this, you can ignore this email.</p>`),
    `Reset your F.I.T. password (link works once, expires in 1 hour):\n${link}\n\nIf you didn't ask for this, ignore this email.`),

  invite: (to: string, name: string, link: string) => sendMail(to, 'Your F.I.T. account is ready',
    layout('Your account is ready', `<p>Hi ${esc(name || 'there')},</p><p>The F.I.T. team made an account for you. Set your password to sign in, book sessions and manage your membership. The link expires in 24 hours; after that use "Forgot password" on the sign-in page.</p>${button(link, 'Set my password')}`),
    `Hi ${name || 'there'},\n\nThe F.I.T. team made an account for you. Set your password: ${link}`),

  receipt: (to: string, o: { number: number; lines: { name: string; amount: string }[]; total: string; receiptUrl?: string | null }) => sendMail(to, `F.I.T. order #${o.number}`,
    layout(`Order #${o.number} confirmed`, `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${o.lines.map((l) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e6e1d8">${esc(l.name)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #e6e1d8">${esc(l.amount)}</td></tr>`).join('')}<tr><td style="padding:12px 0;font-weight:700">Total paid</td><td align="right" style="padding:12px 0;font-weight:700">${esc(o.total)}</td></tr></table>${o.receiptUrl ? `<p><a href="${esc(o.receiptUrl)}" style="color:#c4231a">View your Square receipt</a></p>` : ''}${button(env.siteUrl() + '/account', 'View my account')}`),
    `Order #${o.number} confirmed\n\n${o.lines.map((l) => `${l.name}  ${l.amount}`).join('\n')}\nTotal paid: ${o.total}\n\n${env.siteUrl()}/account`),

  refund: (to: string, number: number, amount: string) => sendMail(to, `Refund for F.I.T. order #${number}`,
    layout('Refund issued', `<p>We refunded <b>${esc(amount)}</b> for order #${number}. It usually shows on your statement in 5 to 10 business days.</p>`),
    `We refunded ${amount} for order #${number}. It usually shows in 5-10 business days.`),
};

// Password links built from Supabase's hashed token so they land on our own page (no redirect allowlist needed).
export const resetLink = (hashedToken: string, type: 'recovery' | 'invite' = 'recovery') =>
  `${env.siteUrl()}/account/reset?token_hash=${encodeURIComponent(hashedToken)}&type=${type}`;
