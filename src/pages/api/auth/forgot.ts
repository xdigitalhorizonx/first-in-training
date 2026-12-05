// "Forgot password": always answers the same way so it can't be used to test which emails have accounts.
import { route, json, body, isEmail, clean } from '../../../lib/http';
import { db } from '../../../lib/supabase';
import { mails, resetLink } from '../../../lib/mail';
export const prerender = false;

const recent = new Map<string, number>(); // light per-instance throttle: 1 email per address per minute

export const POST = route(async ({ request }) => {
  const b = await body(request);
  const email = clean(b.email, 254).toLowerCase();
  const reply = json({ ok: true, message: 'If that email has an account, a reset link is on its way.' });
  if (!isEmail(email)) return reply;
  const last = recent.get(email) || 0;
  if (Date.now() - last < 60_000) return reply;
  recent.set(email, Date.now());
  const { data, error } = await db().auth.admin.generateLink({ type: 'recovery', email });
  if (error || !data?.properties?.hashed_token) return reply; // unknown email: same answer
  await mails.reset(email, resetLink(data.properties.hashed_token));
  return reply;
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
