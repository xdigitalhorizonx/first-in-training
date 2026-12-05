// Admin: recent orders across all customers, optional status filter.
import { route, json, fail } from '../../../lib/http';
import { db, requireAdmin } from '../../../lib/supabase';
export const prerender = false;

const STATUSES = ['pending', 'paid', 'failed', 'refunded', 'partially_refunded'];

export const GET = route(async ({ request, url }) => {
  await requireAdmin(request);
  const status = url.searchParams.get('status') || '';
  if (status && !STATUSES.includes(status)) fail(400, 'Bad status.');
  let q = db().from('orders').select('*, order_items(*), profiles(full_name)').order('created_at', { ascending: false }).limit(150);
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) throw error;
  return json({ orders: data || [] });
});

export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
