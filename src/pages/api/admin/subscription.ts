// Admin: cancel a membership at the end of its paid period, or undo that.
// Square has no "cancel right now": CancelSubscription sets canceled_date to the end of the current billing period
// (https://developer.squareup.com/reference/square/subscriptions-api/cancel-subscription), and canceled_date can only
// be cleared, never set to an earlier date (https://developer.squareup.com/reference/square/objects/Subscription).
// Undo = UpdateSubscription with canceled_date: null (https://developer.squareup.com/reference/square/subscriptions-api/update-subscription).
import { route, json, body, fail } from '../../../lib/http';
import { db, requireAdmin, audit } from '../../../lib/supabase';
import { sq } from '../../../lib/square';
import { needId, sqErr } from './_util';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const id = needId(b.id, 'membership');
  const { data: s, error } = await db().from('subscriptions').select('*, profiles(email)').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!s) fail(404, 'That membership no longer exists.');
  const target = { id: s.user_id, email: (s as any).profiles?.email ?? null };
  const path = `/v2/subscriptions/${encodeURIComponent(s.square_subscription_id)}`;

  let res: any;
  if (b.action === 'cancel') {
    if (!['ACTIVE', 'PENDING', 'PAUSED'].includes(s.status)) fail(400, `This membership is already ${String(s.status).toLowerCase()}.`);
    if (s.canceled_date) fail(400, `Already set to end on ${s.canceled_date}.`);
    try { res = await sq('POST', `${path}/cancel`); }
    catch (e) { fail(502, `Square said: ${sqErr(e)}`); }
  } else if (b.action === 'undo') {
    if (!s.canceled_date || s.status === 'CANCELED') fail(400, 'There is no pending cancel to undo.');
    try { res = await sq('PUT', path, { subscription: { canceled_date: null } }); }
    catch (e) { fail(502, `Square said: ${sqErr(e)}`); }
  } else fail(400, 'Bad action.');

  const sub = res.subscription || {};
  const row = { status: sub.status || s.status, canceled_date: sub.canceled_date || null, charged_through_date: sub.charged_through_date || s.charged_through_date, updated_at: new Date().toISOString() };
  await db().from('subscriptions').update(row).eq('id', s.id);
  await audit(admin.id, b.action === 'cancel' ? 'membership.cancel_at_period_end' : 'membership.undo_cancel', target, { square_subscription_id: s.square_subscription_id, ...row });
  return json({ ok: true, subscription: { ...s, ...row } });
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
