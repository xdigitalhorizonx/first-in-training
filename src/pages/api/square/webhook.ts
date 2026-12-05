// Square → site sync. Subscribe in the Square Developer dashboard to:
// subscription.created, subscription.updated, refund.created, refund.updated.
import { json } from '../../../lib/http';
import { db } from '../../../lib/supabase';
import { verifyWebhook } from '../../../lib/square';
export const prerender = false;

export const POST = async ({ request }: { request: Request }) => {
  const raw = await request.text();
  if (!verifyWebhook(raw, request.headers.get('x-square-hmacsha256-signature'))) return json({ error: 'bad signature' }, 401);
  let evt: any; try { evt = JSON.parse(raw); } catch { return json({ error: 'bad json' }, 400); }
  const obj = evt?.data?.object || {};
  try {
    if (evt.type?.startsWith('subscription.') && obj.subscription) {
      const s = obj.subscription;
      const { data: existing } = await db().from('subscriptions').select('id').eq('square_subscription_id', s.id).maybeSingle();
      const row = { status: s.status, start_date: s.start_date || null, charged_through_date: s.charged_through_date || null, canceled_date: s.canceled_date || null, card_id: s.card_id || null, updated_at: new Date().toISOString() };
      if (existing) await db().from('subscriptions').update(row).eq('id', existing.id);
      else {
        // Made outside the site (e.g. in Square Dashboard): link it by Square customer id if we know them.
        const { data: p } = await db().from('profiles').select('id').eq('square_customer_id', s.customer_id).maybeSingle();
        await db().from('subscriptions').insert({ ...row, square_subscription_id: s.id, user_id: p?.id ?? null });
      }
    }
    if (evt.type?.startsWith('refund.') && obj.refund) {
      const r = obj.refund;
      if (r.status === 'COMPLETED' && r.payment_id) {
        const { data: o } = await db().from('orders').select('id, total_cents').eq('square_payment_id', r.payment_id).maybeSingle();
        if (o) {
          // Re-total from Square so refunds made in the Square Dashboard show up too.
          const { sq } = await import('../../../lib/square');
          const pay = await sq('GET', `/v2/payments/${r.payment_id}`);
          const refunded = pay.payment?.refunded_money?.amount ?? 0;
          await db().from('orders').update({ refunded_cents: refunded, status: refunded >= o.total_cents ? 'refunded' : refunded > 0 ? 'partially_refunded' : 'paid' }).eq('id', o.id);
        }
      }
    }
  } catch (e) { console.error('[webhook]', evt?.type, e); return json({ error: 'sync failed' }, 500); }
  return json({ ok: true });
};

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
