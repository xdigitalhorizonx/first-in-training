// Create an account. Done server-side so we skip Supabase's own emails and send our branded welcome via Resend.
// The browser signs in with the same password right after this returns.
import { route, json, body, fail, isEmail, clean } from '../../../lib/http';
import { db } from '../../../lib/supabase';
import { mails } from '../../../lib/mail';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const b = await body(request);
  const email = clean(b.email, 254).toLowerCase();
  const full_name = clean(b.name, 120);
  const phone = clean(b.phone, 40);
  const password = typeof b.password === 'string' ? b.password : '';
  if (full_name.length < 2) fail(400, 'Enter your name.');
  if (!isEmail(email)) fail(400, 'Enter a valid email.');
  if (password.length < 8 || password.length > 72) fail(400, 'Use 8 to 72 characters for the password.');

  const { data, error } = await db().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, phone } });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) fail(409, 'That email already has an account. Sign in instead, or reset your password.');
    if (/password/i.test(error.message)) fail(400, error.message);
    throw error;
  }
  const r = await mails.welcome(email, full_name);
  if (r.sent) await db().from('profiles').update({ welcome_sent_at: new Date().toISOString() }).eq('id', data.user.id);
  return json({ ok: true });
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
