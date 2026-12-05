// Admin: list/search customers (GET) and add a customer (POST).
import { route, json, body, fail, isEmail, clean } from '../../../lib/http';
import { db, requireAdmin, audit } from '../../../lib/supabase';
import { mails, resetLink } from '../../../lib/mail';
export const prerender = false;

const LIVE = ['ACTIVE', 'PENDING', 'PAUSED'];

export const GET = route(async ({ request, url }) => {
  await requireAdmin(request);
  // Strip characters that would break PostgREST's or() filter; values are then double-quoted.
  const q = clean(url.searchParams.get('q'), 80).replace(/[,()*%\\:"'.]/g, ' ').replace(/\s+/g, ' ').trim();
  const rawQ = clean(url.searchParams.get('q'), 80);
  let query = db().from('profiles').select('id, email, full_name, phone, role, created_at').order('created_at', { ascending: false }).limit(100);
  if (rawQ) {
    const ors: string[] = [];
    if (q) { const p = `%${q}%`; ors.push(`full_name.ilike."${p}"`, `email.ilike."${p}"`, `phone.ilike."${p}"`); }
    // Emails keep their dots and @ (safe inside quotes once commas, quotes and parens are gone).
    const e = rawQ.replace(/[,()*%\\:"']/g, '').trim();
    if (e && e !== q) ors.push(`email.ilike."%${e}%"`);
    // Phone typed as digits matches "(702) 555-1234": 7%0%2%5...
    const digits = rawQ.replace(/\D/g, '');
    if (digits.length >= 3) ors.push(`phone.ilike."%${digits.split('').join('%')}%"`);
    if (!ors.length) return json({ customers: [] });
    query = query.or(ors.join(','));
  }
  const { data: rows, error } = await query;
  if (error) throw error;
  const ids = (rows || []).map((r) => r.id);
  let subs: any[] = [], bals: any[] = [];
  if (ids.length) {
    const [s, b] = await Promise.all([
      db().from('subscriptions').select('user_id, status, canceled_date, updated_at').in('user_id', ids),
      db().from('credit_balances').select('user_id, balance').in('user_id', ids),
    ]);
    if (s.error) throw s.error;
    if (b.error) throw b.error;
    subs = s.data || []; bals = b.data || [];
  }
  const customers = (rows || []).map((r) => {
    const mine = subs.filter((s) => s.user_id === r.id);
    const live = mine.find((s) => LIVE.includes(s.status));
    const last = live || mine.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0];
    return {
      ...r,
      membership: last ? { status: last.status, canceled_date: last.canceled_date } : null,
      credits: bals.find((b) => b.user_id === r.id)?.balance ?? 0,
    };
  });
  return json({ customers });
});

export const POST = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const email = clean(b.email, 254).toLowerCase();
  const full_name = clean(b.name, 120);
  const phone = clean(b.phone, 40);
  if (full_name.length < 2) fail(400, 'Enter their name.');
  if (!isEmail(email)) fail(400, 'Enter a valid email.');

  const { data, error } = await db().auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name, phone } });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) fail(409, 'That email already has an account.');
    throw error;
  }
  const id = data.user.id;
  let mail: { sent: boolean; reason?: string } | null = null;
  if (b.invite) {
    const { data: link, error: lErr } = await db().auth.admin.generateLink({ type: 'recovery', email });
    if (lErr || !link?.properties?.hashed_token) mail = { sent: false, reason: 'Could not make a set-password link.' };
    else {
      const r = await mails.invite(email, full_name, resetLink(link.properties.hashed_token, 'recovery'));
      mail = { sent: r.sent, reason: (r as any).reason };
    }
  }
  await audit(admin.id, 'customer.create', { id, email }, { full_name, phone, invite: !!b.invite, invite_sent: mail?.sent ?? null });
  return json({ ok: true, id, mail });
});
