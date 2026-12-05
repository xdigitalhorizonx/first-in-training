// Admin: refund all or part of a card order through Square, and optionally free the order's event seats.
// RefundPayment: https://developer.squareup.com/reference/square/refunds-api/refund-payment
// GetPayment (refunded_money / total_money): https://developer.squareup.com/reference/square/objects/Payment
import { route, json, body, fail, clean } from '../../../lib/http';
import { db, requireAdmin, audit } from '../../../lib/supabase';
import { sq, idem } from '../../../lib/square';
import { mails } from '../../../lib/mail';
import { usd } from '../../../lib/pricing';
import { needId, sqErr } from './_util';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const id = needId(b.orderId, 'order');
  const { data: o, error } = await db().from('orders').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!o) fail(404, 'That order no longer exists.');
  const target = { id: o.user_id, email: o.email };
  if (!o.square_payment_id || o.total_cents <= 0) fail(400, 'This order had no card payment (free, credits or membership only), so there is nothing to refund.');
  if (!['paid', 'partially_refunded'].includes(o.status)) fail(400, `This order is ${o.status.replace('_', ' ')}, so it can't be refunded.`);

  // Square is the source of truth for what is left (refunds made in the Square Dashboard count too).
  let left = o.total_cents - o.refunded_cents;
  try {
    const pay = await sq('GET', `/v2/payments/${encodeURIComponent(o.square_payment_id)}`);
    const total = pay.payment?.total_money?.amount ?? o.total_cents;
    const done = pay.payment?.refunded_money?.amount ?? 0;
    left = Math.min(left, total - done);
  } catch (e) { fail(502, `Could not read the payment from Square (${sqErr(e)}).`); }
  if (left <= 0) fail(400, 'This order is already fully refunded in Square.');

  const amount = Math.round(Number(b.amountCents));
  if (!Number.isInteger(amount) || amount <= 0) fail(400, 'Enter a refund amount.');
  if (amount > left) fail(400, `You can refund at most ${usd(left)}.`);
  const reason = clean(b.reason, 192) || `F.I.T. order #${o.number}`;

  let refund: any;
  try {
    const r = await sq('POST', '/v2/refunds', {
      idempotency_key: idem(), payment_id: o.square_payment_id,
      amount_money: { amount, currency: 'USD' }, reason,
    });
    refund = r.refund;
  } catch (e) {
    await audit(admin.id, 'order.refund_failed', target, { order: o.number, amount_cents: amount, error: sqErr(e) });
    fail(502, `Square refused the refund: ${sqErr(e)}`);
  }
  if (['REJECTED', 'FAILED'].includes(refund?.status)) {
    await audit(admin.id, 'order.refund_failed', target, { order: o.number, amount_cents: amount, refund_id: refund.id, status: refund.status });
    fail(502, `Square ${String(refund.status).toLowerCase()} the refund.`);
  }

  const refunded = o.refunded_cents + amount;
  const status = refunded >= o.total_cents ? 'refunded' : 'partially_refunded';
  await db().from('orders').update({ refunded_cents: refunded, status }).eq('id', o.id);

  let seatsFreed = 0;
  if (b.freeSeats) {
    const { data: freed, error: fErr } = await db().from('event_registrations').update({ status: 'cancelled' }).eq('order_id', o.id).eq('status', 'reserved').select('id');
    if (fErr) throw fErr;
    seatsFreed = freed?.length || 0;
  }

  const mail = await mails.refund(o.email, o.number, usd(amount));
  await audit(admin.id, 'order.refund', target, {
    order: o.number, amount_cents: amount, refund_id: refund?.id, square_status: refund?.status, reason,
    refunded_total_cents: refunded, seats_freed: seatsFreed, email_sent: mail.sent,
  });
  return json({ ok: true, status, refundedCents: refunded, squareStatus: refund?.status, seatsFreed, mail: { sent: mail.sent, reason: (mail as any).reason ?? null } });
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
