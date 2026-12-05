import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env, configured } from './env';
import { fail } from './http';

let admin: SupabaseClient | null = null;
// Service-role client: bypasses RLS. Only ever used inside server routes.
export function db(): SupabaseClient {
  if (!configured.supabase()) fail(503, 'Accounts are not connected yet.');
  if (!admin) admin = createClient(env.supabaseUrl(), env.supabaseService(), { auth: { persistSession: false, autoRefreshToken: false } });
  return admin!;
}

// Who is calling? Reads the Supabase access token the browser sends as "Authorization: Bearer ...".
export async function currentUser(request: Request) {
  const h = request.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const { data, error } = await db().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export async function requireUser(request: Request) {
  const u = await currentUser(request);
  if (!u) fail(401, 'Please sign in.');
  return u!;
}

export async function requireAdmin(request: Request) {
  const u = await requireUser(request);
  const { data } = await db().from('profiles').select('role').eq('id', u.id).single();
  if (data?.role !== 'admin') fail(403, 'Admins only.');
  return u;
}

export async function audit(adminId: string, action: string, target: { id?: string | null; email?: string | null } = {}, details: Record<string, unknown> = {}) {
  await db().from('admin_audit').insert({ admin_id: adminId, action, target_user: target.id ?? null, target_email: target.email ?? null, details });
}

export async function creditBalance(userId: string) {
  const { data } = await db().from('credit_ledger').select('delta').eq('user_id', userId);
  return (data || []).reduce((n, r: any) => n + r.delta, 0);
}
