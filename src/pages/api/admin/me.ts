// Who is signed in to /admin. Non-admins get 403, which the page turns into "This account isn't an admin".
import { route, json } from '../../../lib/http';
import { db, requireAdmin } from '../../../lib/supabase';
import { configured } from '../../../lib/env';
export const prerender = false;

export const GET = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const { data } = await db().from('profiles').select('full_name, email').eq('id', admin.id).single();
  return json({
    id: admin.id, email: data?.email || admin.email, name: data?.full_name || '',
    connected: { square: configured.square(), email: configured.resend() },
  });
});

export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
