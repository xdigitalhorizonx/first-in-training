// Admin: list events with seat counts (GET), create (POST), edit or cancel (PATCH).
// Times are entered as Las Vegas wall-clock time and stored as UTC.
import { route, json, body, fail, clean } from '../../../lib/http';
import { db, requireAdmin, audit } from '../../../lib/supabase';
import { needId, vegasToUtc } from './_util';
export const prerender = false;

export const GET = route(async ({ request, url }) => {
  await requireAdmin(request);
  const past = url.searchParams.get('scope') === 'past';
  // "Upcoming" includes anything that hasn't ended yet, so a running session still shows.
  const now = new Date().toISOString();
  let q = db().from('events').select('*').limit(past ? 100 : 200);
  q = past ? q.lt('ends_at', now).order('starts_at', { ascending: false }) : q.gte('ends_at', now).order('starts_at');
  const { data: events, error } = await q;
  if (error) throw error;
  const ids = (events || []).map((e) => e.id);
  const seats: Record<string, number> = {};
  if (ids.length) {
    const { data: regs, error: rErr } = await db().from('event_registrations').select('event_id').in('event_id', ids).eq('status', 'reserved');
    if (rErr) throw rErr;
    for (const r of regs || []) seats[r.event_id] = (seats[r.event_id] || 0) + 1;
  }
  return json({ events: (events || []).map((e) => ({ ...e, seats: seats[e.id] || 0 })) });
});

function readEvent(b: any) {
  const title = clean(b.title, 120) || 'Group workout';
  const place = clean(b.place, 160);
  const address = clean(b.address, 240);
  const notes = clean(b.notes, 2000);
  const starts_at = vegasToUtc(b.date, b.start);
  const ends_at = vegasToUtc(b.date, b.end);
  if (!starts_at) fail(400, 'Enter a valid date and start time.');
  if (!ends_at) fail(400, 'Enter a valid end time.');
  if (ends_at! <= starts_at!) fail(400, 'End time must be after the start time (same day).');
  if (!place) fail(400, 'Enter the place.');
  const price = Number(b.price);
  if (!Number.isFinite(price) || price < 0 || price > 10000) fail(400, 'Enter a price from $0 to $10,000.');
  const price_cents = Math.round(price * 100);
  let capacity: number | null = null;
  if (b.capacity !== '' && b.capacity != null) {
    capacity = Number(b.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) fail(400, 'Capacity must be a whole number above 0, or blank for no limit.');
  }
  return { title, place, address, notes, starts_at: starts_at!, ends_at: ends_at!, price_cents, capacity };
}

async function seatsTaken(eventId: string) {
  const { count, error } = await db().from('event_registrations').select('id', { count: 'exact', head: true }).eq('event_id', eventId).eq('status', 'reserved');
  if (error) throw error;
  return count || 0;
}

export const POST = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const ev = readEvent(await body(request));
  if (new Date(ev.starts_at) <= new Date()) fail(400, 'That start time is in the past.');
  const { data, error } = await db().from('events').insert(ev).select().single();
  if (error) throw error;
  await audit(admin.id, 'event.create', {}, { event_id: data.id, ...ev });
  return json({ ok: true, event: { ...data, seats: 0 } });
});

export const PATCH = route(async ({ request }) => {
  const admin = await requireAdmin(request);
  const b = await body(request);
  const id = needId(b.id, 'event');
  const { data: old, error } = await db().from('events').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!old) fail(404, 'That event no longer exists.');
  const taken = await seatsTaken(id);

  if (b.cancel) {
    if (old.status === 'cancelled') fail(400, 'This event is already cancelled.');
    // The page warns first; the server double-checks so a stale page can't skip the warning.
    if (taken > 0 && Number(b.seatsAcknowledged) !== taken) return json({ error: `This event has ${taken} seat${taken === 1 ? '' : 's'} booked.`, seats: taken, needsConfirm: true }, 409);
    const { error: uErr } = await db().from('events').update({ status: 'cancelled' }).eq('id', id);
    if (uErr) throw uErr;
    await audit(admin.id, 'event.cancel', {}, { event_id: id, title: old.title, starts_at: old.starts_at, seats_booked: taken });
    return json({ ok: true, seats: taken });
  }

  if (b.restore) {
    if (old.status !== 'cancelled') fail(400, 'This event is not cancelled.');
    const { error: uErr } = await db().from('events').update({ status: 'scheduled' }).eq('id', id);
    if (uErr) throw uErr;
    await audit(admin.id, 'event.restore', {}, { event_id: id, title: old.title, starts_at: old.starts_at });
    return json({ ok: true });
  }

  const ev = readEvent(b);
  if (ev.capacity !== null && ev.capacity < taken) fail(400, `${taken} seats are already booked, so capacity can't be lower than ${taken}.`);
  const { data, error: uErr } = await db().from('events').update(ev).eq('id', id).select().single();
  if (uErr) throw uErr;
  const changes: Record<string, unknown> = {};
  const same = (k: string, a: any, c: any) => (k.endsWith('_at') ? new Date(a).getTime() === new Date(c).getTime() : a === c);
  for (const k of Object.keys(ev)) if (!same(k, (old as any)[k], (ev as any)[k])) changes[k] = { from: (old as any)[k], to: (ev as any)[k] };
  await audit(admin.id, 'event.update', {}, { event_id: id, title: ev.title, changes });
  return json({ ok: true, event: { ...data, seats: taken } });
});
