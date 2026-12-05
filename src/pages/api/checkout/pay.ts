// Place an order. Signed-in customers only. Prices are re-worked here (never trusted from the browser),
// one-time items are charged through a Square order + payment, and a membership becomes a Square subscription
// on a saved card.
import { route, json, body, fail } from '../../../lib/http';
import { db, requireUser } from '../../../lib/supabase';
import { priceCart, usd } from '../../../lib/pricing';
import { sq, idem, ensureCustomer, friendlyPaymentError } from '../../../lib/square';
import { env, configured } from '../../../lib/env';
import { mails } from '../../../lib/mail';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const user = await requireUser(request);
  const b = await body(request);
  const priced = await priceCart(b.items, user.id, { useCredits: !!b.useCredits });
  if (priced.problems.length) return json({ error: priced.problems.join(' '), priced }, 409);
  if (!priced.lines.length) fail(400, 'Your cart is empty.');
  if (Number(b.expectTotal) !== priced.total) return json({ error: 'Prices changed since you opened checkout. Please check the new total.', priced }, 409);

  const needsCard = priced.total > 0 || !!priced.membership;
  if (needsCard && !configured.square()) fail(503, 'Online payments are not connected yet. Please contact F.I.T. to book.');
  if (priced.membership && !configured.squareMembership()) fail(503, 'Membership sign-up is not connected yet. Please contact F.I.T.');
  if (needsCard && (typeof b.sourceId !== 'string' || !b.sourceId)) fail(400, 'Enter your payment details.');

  const { data: profile } = await db().from('profiles').select('*').eq('id', user.id).single();
  if (!profile) fail(400, 'Your profile is missing. Please sign out and in again.');

  let customerId: string | null = profile.square_customer_id;
  if (needsCard) {
    customerId = await ensureCustomer(profile);
    if (customerId !== profile.square_customer_id) await db().from('profiles').update({ square_customer_id: customerId }).eq('id', user.id);
  }

  // A membership needs a card on file; the one-time items are then charged to that same saved card.
  let cardId: string | null = null;
  if (priced.membership) {
    try {
      const r = await sq('POST', '/v2/cards', { idempotency_key: idem(), source_id: b.sourceId, verification_token: b.verificationToken || undefined, card: { customer_id: customerId, cardholder_name: profile.full_name || undefined } });
      cardId = r.card.id;
    } catch (e) { return json({ error: friendlyPaymentError(e) }, 402); }
  }

  // Record the order first so it has a number even if the card fails.
  const { data: order, error: oErr } = await db().from('orders').insert({
    user_id: user.id, email: profile.email, status: 'pending',
    subtotal_cents: priced.subtotal, discount_cents: priced.discount, total_cents: priced.total, credits_used: priced.creditsUsed,
  }).select().single();
  if (oErr) throw oErr;
  await db().from('order_items').insert(priced.lines.map((l) => ({
    order_id: order.id, kind: l.kind, ref: l.ref, name: l.name, variant: l.variant, unit_cents: l.unit_cents, qty: l.qty,
    discount_cents: l.discount_cents, line_cents: l.kind === 'membership' ? 0 : l.line_cents, note: l.note,
  })));

  let paymentId: string | null = null, receiptUrl: string | null = null, squareOrderId: string | null = null;
  if (priced.total > 0) {
    try {
      const today = priced.lines.filter((l) => l.kind !== 'membership');
      const discounts = today.filter((l) => l.discount_cents > 0).map((l, i) => ({ uid: `d${i}`, name: l.note || 'Discount', type: 'FIXED_AMOUNT', amount_money: { amount: l.discount_cents, currency: 'USD' }, scope: 'LINE_ITEM' }));
      let di = 0;
      const sqOrder = await sq('POST', '/v2/orders', {
        idempotency_key: `order-${order.id}`,
        order: {
          location_id: env.squareLocation(), reference_id: String(order.number), customer_id: customerId,
          line_items: today.map((l) => ({
            name: l.name.slice(0, 500), variation_name: l.variant ? l.variant.slice(0, 255) : undefined, quantity: String(l.qty),
            base_price_money: { amount: l.unit_cents, currency: 'USD' },
            applied_discounts: l.discount_cents > 0 ? [{ discount_uid: `d${di++}` }] : undefined,
          })),
          discounts: discounts.length ? discounts : undefined,
        },
      });
      squareOrderId = sqOrder.order.id;
      const due = sqOrder.order.net_amount_due_money?.amount ?? sqOrder.order.total_money?.amount;
      if (due !== priced.total) throw new Error(`Square total ${due} != site total ${priced.total}`);
      const pay = await sq('POST', '/v2/payments', {
        idempotency_key: `pay-${order.id}`, source_id: cardId || b.sourceId, verification_token: cardId ? undefined : (b.verificationToken || undefined),
        amount_money: { amount: priced.total, currency: 'USD' }, order_id: squareOrderId, customer_id: customerId,
        location_id: env.squareLocation(), reference_id: String(order.number), buyer_email_address: profile.email,
        note: `F.I.T. order #${order.number}`, autocomplete: true,
      });
      paymentId = pay.payment.id; receiptUrl = pay.payment.receipt_url || null;
    } catch (e: any) {
      await db().from('orders').update({ status: 'failed', square_order_id: squareOrderId, notes: String(e?.message || e).slice(0, 500) }).eq('id', order.id);
      if (e?.message?.startsWith('Square total')) { console.error('[pay]', e.message); fail(500, 'We could not total your order. You have not been charged.'); }
      return json({ error: friendlyPaymentError(e) }, 402);
    }
  }

  await db().from('orders').update({ status: 'paid', square_payment_id: paymentId, square_order_id: squareOrderId, receipt_url: receiptUrl }).eq('id', order.id);

  // Seats, credits and the first-free flag.
  const seats = priced.lines.filter((l) => l.kind === 'event');
  if (seats.length) await db().from('event_registrations').insert(seats.map((l) => ({ event_id: l.ref, user_id: user.id, order_id: order.id, paid_with: l.paid_with || 'card' })));
  if (priced.creditsUsed) await db().from('credit_ledger').insert({ user_id: user.id, delta: -priced.creditsUsed, reason: `Used on order #${order.number}`, order_id: order.id });
  if (seats.some((l) => l.paid_with === 'first_free')) await db().from('profiles').update({ first_free_used: true }).eq('id', user.id);

  // Membership: Square bills the first month now and every month after.
  let membershipNote: string | null = null;
  if (priced.membership && cardId) {
    try {
      const s = await sq('POST', '/v2/subscriptions', {
        idempotency_key: `sub-${order.id}`, location_id: env.squareLocation(), plan_variation_id: env.squareMembershipPlanVariation(),
        customer_id: customerId, card_id: cardId, timezone: 'America/Los_Angeles',
      });
      const sub = s.subscription;
      await db().from('subscriptions').upsert({
        user_id: user.id, square_subscription_id: sub.id, plan: 'monthly-membership', status: sub.status, start_date: sub.start_date,
        charged_through_date: sub.charged_through_date || null, canceled_date: sub.canceled_date || null, card_id: cardId, updated_at: new Date().toISOString(),
      }, { onConflict: 'square_subscription_id' });
    } catch (e: any) {
      console.error('[pay] subscription failed', e?.message);
      membershipNote = 'Your other items went through, but the membership did not start. F.I.T. has been told and will sort it out; you have not been charged for it.';
      await db().from('orders').update({ notes: 'Membership failed to start: ' + String(e?.message || e).slice(0, 400) }).eq('id', order.id);
    }
  }

  const mail = await mails.receipt(profile.email, {
    number: order.number,
    lines: priced.lines.map((l) => ({ name: l.name + (l.variant ? ` (${l.variant})` : '') + (l.note ? ` - ${l.note}` : ''), amount: l.kind === 'membership' ? `${usd(l.unit_cents)}/month` : usd(l.line_cents) })),
    total: usd(priced.total), receiptUrl,
  });

  return json({ ok: true, order: { id: order.id, number: order.number, total: priced.total, receiptUrl, emailSent: !!mail.sent }, membershipNote });
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
