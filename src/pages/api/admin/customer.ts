// Admin: one customer's full record (GET), edit name/phone/role (PATCH), delete the account (DELETE).
import { route, json, body, fail, clean } from '../../../lib/http';
import { db, requireAdmin, audit } from '../../../lib/supabase';
import { sq } from '../../../lib/square';
import { configured } from '../../../lib/env';
import { profileOr404, sqErr } from './_util';
export const prerender = false;

export const GET = route(async ({ request, url }) => {
  const admin = await requireAdmin(request);
  const p = await profileOr404(url.searchParams.get('id'));
  const nowIso = new Date().toISOString();
  const [certs, ledger, subs, orders, seats, upcoming] = await Promise.all([
    db().from('certifications').select('*').eq('user_id', p.id).order('created_at'),
    db().from('credit_ledger').select('id, delta, reason, order_id, admin_id, created_at').eq('user_id', p.id).order('created_at', { ascending: false }),
    db().from('subscriptions').select('*').eq('user_id', p.id).order('updated_at', { ascending: false }),
    db().from('orders').select('*, order_items(*)').eq('user_id', p.id).order('created_at', { ascending: false }).limit(50),
    db().from('event_registrations').select('id, event_id, order_id, paid_with, status, created_at, events(title, starts_at, place, status)').eq('user_id', p.id).order('created_at', { ascending: false }).limit(100),
    db().from('events').select('id, title, starts_at, place, capacity').eq('status', 'scheduled').gt('starts_at', nowIso).order('starts_at').limit(60),
  ]);
  for (const r of [certs, ledger, subs, orders, seats, upcoming]) if (r.error) throw r.error;

  // Names for "added by" on credit rows.
  const adminIds = [...new Set((ledger.data || []).map((l) => l.admin_id).filter(Boolean))];
  const names: Record<string, string> = {};
  if (adminIds.length) {
    const { data } = await db().from('profiles').select('id, full_name, email').in('id', adminIds);
    for (const a of data || []) names[a.id] = a.full_name || a.email;
  }

  let avatarUrl: string | null = null;
  if (p.avatar_path) {
    const { data } = await db().storage.from('avatars').createSignedUrl(p.avatar_path, 600);
    avatarUrl = data?.signedUrl || null;
  }

  return json({
    profile: p,
    isSelf: p.id === admin.id,
    avatarUrl,
    certifications: certs.data || [],
    credits: {
      balance: (ledger.data || []).reduce((n, l) => n + l.delta, 0),
      ledger: (ledger.data || []).map((l) => ({ ...l, admin_name: l.admin_id ? names[l.admin_id] || 'Removed admin' : null })),
    },
    subscriptions: subs.data || [],
    orders: orders.data || [],
    seats: seats.data || [],
    upcoming: upcoming.data || [],
  });
});

export const PATCH = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const p = await profileOr404(b.id);
  const patch: Record<string, unknown> = {};
  if ('full_name' in b) {
    const n = clean(b.full_name, 120);
    if (n.length < 2) fail(400, 'Enter their name.');
    patch.full_name = n;
  }
  if ('phone' in b) patch.phone = clean(b.phone, 40);
  if ('role' in b) {
    if (b.role !== 'admin' && b.role !== 'customer') fail(400, 'Bad role.');
    if (p.id === admin.id && b.role !== 'admin') fail(400, "You can't remove your own admin access. Ask another admin.");
    patch.role = b.role;
  }
  if (!Object.keys(patch).length) fail(400, 'Nothing to change.');
  const { error } = await db().from('profiles').update(patch).eq('id', p.id);
  if (error) throw error;
  const changes: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) changes[k] = { from: (p as any)[k], to: patch[k] };
  const action = 'role' in patch && Object.keys(patch).length === 1 ? (patch.role === 'admin' ? 'customer.make_admin' : 'customer.remove_admin') : 'customer.update';
  await audit(admin.id, action, { id: p.id, email: p.email }, changes);
  return json({ ok: true });
});

// Delete: stop any live Square membership, remove their photos, then delete the login.
// The profile, certifications and credits cascade; orders and seats stay with user_id set to null.
export const DELETE = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const p = await profileOr404(b.id);
  if (p.id === admin.id) fail(400, "You can't delete your own account.");
  if (clean(b.confirm, 254).toLowerCase() !== String(p.email).toLowerCase()) fail(400, 'Type their email exactly to confirm.');

  const { data: subs, error: sErr } = await db().from('subscriptions').select('*').eq('user_id', p.id).in('status', ['ACTIVE', 'PENDING', 'PAUSED']);
  if (sErr) throw sErr;
  const toCancel = (subs || []).filter((s) => !s.canceled_date);
  if (toCancel.length && !configured.square()) fail(503, 'They have a live membership and Square is not connected, so it cannot be cancelled. Not deleted.');
  const cancelled: string[] = [];
  for (const s of toCancel) {
    try {
      // https://developer.squareup.com/reference/square/subscriptions-api/cancel-subscription (ends at period end)
      const r = await sq('POST', `/v2/subscriptions/${encodeURIComponent(s.square_subscription_id)}/cancel`);
      const sub = r.subscription || {};
      await db().from('subscriptions').update({ status: sub.status || s.status, canceled_date: sub.canceled_date || null, charged_through_date: sub.charged_through_date || s.charged_through_date, updated_at: new Date().toISOString() }).eq('id', s.id);
      cancelled.push(s.square_subscription_id);
    } catch (e) {
      await audit(admin.id, 'customer.delete_failed', { id: p.id, email: p.email }, { step: 'cancel_subscription', subscription: s.square_subscription_id, error: sqErr(e), cancelled });
      fail(502, `Square would not cancel their membership (${sqErr(e)}). Not deleted.`);
    }
  }

  // Their photo folder: avatars/<uid>/...
  const { data: files } = await db().storage.from('avatars').list(p.id, { limit: 1000 });
  const paths = (files || []).filter((f: any) => f.name).map((f: any) => `${p.id}/${f.name}`);
  if (paths.length) {
    const { error } = await db().storage.from('avatars').remove(paths);
    if (error) console.error('[admin delete] avatar remove', error.message);
  }

  const { error: dErr } = await db().auth.admin.deleteUser(p.id);
  if (dErr) {
    await audit(admin.id, 'customer.delete_failed', { id: p.id, email: p.email }, { step: 'delete_user', error: dErr.message, cancelled });
    throw dErr;
  }
  await audit(admin.id, 'customer.delete', { id: p.id, email: p.email }, { full_name: p.full_name, memberships_cancelled: cancelled, files_removed: paths.length });
  return json({ ok: true, membershipsCancelled: cancelled.length });
});
