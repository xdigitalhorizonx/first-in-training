// Browser Supabase client (anon key + the signed-in user's session). RLS limits it to the user's own rows.
import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.PUBLIC_SUPABASE_URL, key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
export const sbReady = !!(url && key);
export const sb = sbReady ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'fit.auth' } }) : null;

export async function session() { if (!sb) return null; const { data } = await sb.auth.getSession(); return data.session; }

// fetch() to our own /api routes with the user's token attached.
export async function api(path, payload, method) {
  const s = await session();
  const r = await fetch(path, {
    method: method || (payload === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json', ...(s ? { authorization: 'Bearer ' + s.access_token } : {}) },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Request failed (' + r.status + ')'); e.status = r.status; e.data = data; throw e; }
  return data;
}
