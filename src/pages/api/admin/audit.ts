// Admin: activity log, newest first.
import { route, json } from '../../../lib/http';
import { db, requireAdmin } from '../../../lib/supabase';
export const prerender = false;

export const GET = route(async ({ request, url }) => {
  await requireAdmin(request);
  const before = url.searchParams.get('before');
  let q = db().from('admin_audit').select('*, profiles(full_name, email)').order('created_at', { ascending: false }).limit(100);
  if (before && !Number.isNaN(Date.parse(before))) q = q.lt('created_at', new Date(before).toISOString());
  const { data, error } = await q;
  if (error) throw error;
  return json({ entries: data || [] });
});

export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
