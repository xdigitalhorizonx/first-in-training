// Admin: add or remove session credits (writes one ledger row; balance = sum of rows).
import { route, json, body, fail, clean } from '../../../lib/http';
import { db, requireAdmin, audit, creditBalance } from '../../../lib/supabase';
import { profileOr404 } from './_util';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const p = await profileOr404(b.id);
  const delta = Number(b.delta);
  const reason = clean(b.reason, 200);
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100) fail(400, 'Enter a whole number of credits from 1 to 100.');
  if (reason.length < 2) fail(400, 'Add a short reason.');
  const before = await creditBalance(p.id);
  if (before + delta < 0) fail(400, `They only have ${before} credit${before === 1 ? '' : 's'}.`);
  const { error } = await db().from('credit_ledger').insert({ user_id: p.id, delta, reason, admin_id: admin.id });
  if (error) throw error;
  await audit(admin.id, delta > 0 ? 'credits.add' : 'credits.remove', { id: p.id, email: p.email }, { delta, reason, balance_before: before, balance_after: before + delta });
  return json({ ok: true, balance: before + delta });
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
