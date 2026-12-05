// Admin: email a customer a password reset link.
import { route, json, body } from '../../../lib/http';
import { db, requireAdmin, audit } from '../../../lib/supabase';
import { mails, resetLink } from '../../../lib/mail';
import { profileOr404 } from './_util';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const p = await profileOr404(b.id);
  const { data, error } = await db().auth.admin.generateLink({ type: 'recovery', email: p.email });
  if (error || !data?.properties?.hashed_token) {
    await audit(admin.id, 'customer.reset_failed', { id: p.id, email: p.email }, { error: error?.message || 'no token' });
    return json({ ok: false, sent: false, reason: 'Could not make a reset link for this account.' }, 502);
  }
  const r = await mails.reset(p.email, resetLink(data.properties.hashed_token, 'recovery'));
  await audit(admin.id, 'customer.reset_password', { id: p.id, email: p.email }, { sent: r.sent, reason: (r as any).reason ?? null });
  return json({ ok: true, sent: r.sent, reason: (r as any).reason ?? null });
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
