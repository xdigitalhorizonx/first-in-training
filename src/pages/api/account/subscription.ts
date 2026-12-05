// Membership self-service for the signed-in customer: cancel at period end, undo a pending cancel, or swap the card.
// Square docs (checked 2026-12-04):
//   cancel  POST   /v2/subscriptions/{id}/cancel           -> { subscription, actions:[CANCEL] }, sets canceled_date to period end
//   actions GET    /v2/subscriptions/{id}?include=actions  -> subscription.actions[] { id, type, effective_date }
//   undo    DELETE /v2/subscriptions/{id}/actions/{action} -> { subscription }
//           (fallback per "Manage subscriptions" guide: PUT /v2/subscriptions/{id} { subscription: { canceled_date: null } })
//   card    POST   /v2/cards, then PUT /v2/subscriptions/{id} { subscription: { card_id } }
import { route, json, body, fail } from '../../../lib/http';
import { db, requireUser } from '../../../lib/supabase';
import { sq, idem, ensureCustomer, friendlyPaymentError, SquareError } from '../../../lib/square';
import { configured } from '../../../lib/env';
export const prerender = false;

const LIVE = ['ACTIVE', 'PENDING', 'PAUSED'];

export const POST = route(async ({ request }) => {
  const user = await requireUser(request);
  const b = await body(request);
  const action = String(b.action || '');
  if (!['cancel', 'resume', 'card'].includes(action)) fail(400, 'Unknown action.');
  if (!configured.square()) fail(503, 'Payments are not connected yet. Please contact F.I.T.');

  const { data: row } = await db().from('subscriptions').select('*')
    .eq('user_id', user.id).in('status', LIVE).order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!row) fail(404, 'We could not find an active membership on your account.');
  const id = encodeURIComponent(row.square_subscription_id);

  let sub: any;
  try {
    if (action === 'cancel') {
      if (row.canceled_date) fail(409, 'Your membership is already set to end.');
      sub = (await sq('POST', `/v2/subscriptions/${id}/cancel`, {})).subscription;
    } else if (action === 'resume') {
      const cur = (await sq('GET', `/v2/subscriptions/${id}?include=actions`)).subscription;
      const pending = (cur.actions || []).find((a: any) => a.type === 'CANCEL');
      if (pending) sub = (await sq('DELETE', `/v2/subscriptions/${id}/actions/${encodeURIComponent(pending.id)}`)).subscription;
      else if (cur.canceled_date) sub = (await sq('PUT', `/v2/subscriptions/${id}`, { subscription: { canceled_date: null } })).subscription;
      else sub = cur; // nothing to undo; just resync
    } else {
      if (typeof b.sourceId !== 'string' || !b.sourceId) fail(400, 'Enter your card details.');
      const { data: profile } = await db().from('profiles').select('*').eq('id', user.id).single();
      if (!profile) fail(400, 'Your profile is missing. Please sign out and in again.');
      const customerId = await ensureCustomer(profile);
      if (customerId !== profile.square_customer_id) await db().from('profiles').update({ square_customer_id: customerId }).eq('id', user.id);
      let cardId: string;
      try {
        const c = await sq('POST', '/v2/cards', {
          idempotency_key: idem(), source_id: b.sourceId, verification_token: b.verificationToken || undefined,
          card: { customer_id: customerId, cardholder_name: profile.full_name || undefined },
        });
        cardId = c.card.id;
      } catch (e) { return json({ error: friendlyPaymentError(e) }, 402); }
      sub = (await sq('PUT', `/v2/subscriptions/${id}`, { subscription: { card_id: cardId } })).subscription;
    }
  } catch (e) {
    if (e instanceof SquareError) {
      console.error('[subscription]', action, e.status, e.message);
      if (action === 'card') return json({ error: friendlyPaymentError(e) }, 402);
      fail(502, 'Square could not make that change right now. Please try again or contact F.I.T.');
    }
    throw e;
  }

  const patch = {
    status: sub.status || row.status,
    charged_through_date: sub.charged_through_date || null,
    canceled_date: sub.canceled_date || null,
    card_id: sub.card_id || row.card_id,
    updated_at: new Date().toISOString(),
  };
  const { data: saved, error } = await db().from('subscriptions').update(patch).eq('id', row.id).select().single();
  if (error) throw error;
  return json({ ok: true, subscription: saved });
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
