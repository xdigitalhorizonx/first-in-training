// Admin: event roster (GET ?event=), add a customer to an event free of charge (POST), cancel a seat (PATCH).
import { route, json, body, fail } from '../../../lib/http';
import { db, requireAdmin, audit } from '../../../lib/supabase';
import { needId, profileOr404 } from './_util';
export const prerender = false;

export const GET = route(async ({ request, url }) => {
  await requireAdmin(request);
  const id = needId(url.searchParams.get('event'), 'event');
  const { data: event, error } = await db().from('events').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!event) fail(404, 'That event no longer exists.');
  const { data: regs, error: rErr } = await db().from('event_registrations')
    .select('id, user_id, order_id, paid_with, status, created_at, profiles(full_name, email, phone, ems_status, ems_expires)')
    .eq('event_id', id).eq('status', 'reserved').order('created_at');
  if (rErr) throw rErr;
  return json({ event, roster: regs || [] });
});

export const POST = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const p = await profileOr404(b.userId);
  const eventId = needId(b.eventId, 'event');
  const { data: e, error } = await db().from('events').select('*').eq('id', eventId).maybeSingle();
  if (error) throw error;
  if (!e) fail(404, 'That event no longer exists.');
  if (e.status !== 'scheduled') fail(400, 'That event is cancelled.');
  if (new Date(e.ends_at) <= new Date()) fail(400, 'That event is over.');
  const { data: mine } = await db().from('event_registrations').select('id').eq('event_id', e.id).eq('user_id', p.id).eq('status', 'reserved').limit(1);
  if (mine?.length) fail(409, 'They already have a seat for this event.');
  if (e.capacity) {
    const { count } = await db().from('event_registrations').select('id', { count: 'exact', head: true }).eq('event_id', e.id).eq('status', 'reserved');
    if ((count || 0) >= e.capacity) fail(409, `This event is full (${e.capacity} seats). Raise the capacity first if you want to add them.`);
  }
  const { data: reg, error: iErr } = await db().from('event_registrations').insert({ event_id: e.id, user_id: p.id, paid_with: 'admin' }).select().single();
  if (iErr) throw iErr;
  await audit(admin.id, 'seat.add', { id: p.id, email: p.email }, { event_id: e.id, title: e.title, starts_at: e.starts_at, registration_id: reg.id });
  return json({ ok: true, registration: reg });
});

export const PATCH = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const id = needId(b.id, 'seat');
  const { data: r, error } = await db().from('event_registrations').select('*, events(title, starts_at), profiles(email)').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!r) fail(404, 'That seat no longer exists.');
  if (r.status !== 'reserved') fail(400, 'That seat is already cancelled.');
  const { error: uErr } = await db().from('event_registrations').update({ status: 'cancelled' }).eq('id', id);
  if (uErr) throw uErr;
  await audit(admin.id, 'seat.cancel', { id: r.user_id, email: (r as any).profiles?.email ?? null }, { registration_id: id, event_id: r.event_id, title: (r as any).events?.title, starts_at: (r as any).events?.starts_at, paid_with: r.paid_with, order_id: r.order_id });
  return json({ ok: true });
});
