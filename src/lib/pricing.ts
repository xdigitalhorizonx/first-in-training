// The server's price check. The browser cart only says WHAT someone wants; every price, discount and
// seat count is worked out here from products.js and the events table, so a edited cart can't change a price.
import { products } from '../data/products.js';
import { db, creditBalance } from './supabase';

export type CartIn = { id: string; variant?: string; qty?: number };
export type Line = {
  key: string; kind: 'event' | 'plan' | 'one_on_one' | 'membership'; ref: string; name: string; variant: string;
  unit_cents: number; qty: number; discount_cents: number; line_cents: number; note: string;
  paid_with?: 'card' | 'credit' | 'first_free' | 'member';
};
export type Priced = {
  lines: Line[]; problems: string[];
  subtotal: number; discount: number; total: number; // total = charged today (membership excluded; Square bills it)
  creditsUsed: number; creditBalance: number; membership: Line | null; recurringCents: number;
  firstFreeAvailable: boolean; isMember: boolean;
};

const MEMBER_SEATS_PER_MONTH = 4;
const vegasMonth = (d: Date) => d.toLocaleString('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' });

export async function activeMembership(userId: string) {
  const { data } = await db().from('subscriptions').select('*').eq('user_id', userId).in('status', ['ACTIVE', 'PENDING']).limit(1);
  return data?.[0] || null;
}

export async function priceCart(items: CartIn[], userId: string | null, opts: { useCredits?: boolean } = {}): Promise<Priced> {
  const problems: string[] = [];
  const lines: Line[] = [];
  const list = Array.isArray(items) ? items.slice(0, 30) : [];

  // Who is buying (only matters for event seat discounts and the membership rule).
  let profile: any = null, member: any = null, balance = 0, priorSeats = 0, memberSeatsThisMonth = 0;
  const myEvents = new Set<string>();
  if (userId) {
    const [{ data: p }, m, b, { data: regs }] = await Promise.all([
      db().from('profiles').select('id, first_free_used').eq('id', userId).single(),
      activeMembership(userId),
      creditBalance(userId),
      db().from('event_registrations').select('event_id, paid_with, created_at, status').eq('user_id', userId),
    ]);
    profile = p; member = m; balance = b;
    const now = vegasMonth(new Date());
    for (const r of regs || []) {
      if (r.paid_with !== 'admin') priorSeats++; // seats an owner added by hand don't use up the free first session
      if (r.status === 'reserved') myEvents.add(r.event_id);
      if (r.paid_with === 'member' && r.status === 'reserved' && vegasMonth(new Date(r.created_at)) === now) memberSeatsThisMonth++;
    }
  }
  let firstFree = !!userId && !!profile && !profile.first_free_used && priorSeats === 0;
  const firstFreeAvailable = firstFree;
  let credits = opts.useCredits ? balance : 0;
  let creditsUsed = 0;

  // Events in the cart, fetched in one query.
  const eventIds = list.filter((i) => String(i.id).startsWith('event:')).map((i) => String(i.id).slice(6));
  const events = new Map<string, any>();
  if (eventIds.length) {
    const { data } = await db().from('events').select('*').in('id', eventIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x)));
    for (const e of data || []) events.set(e.id, e);
  }
  const seatsTaken = new Map<string, number>();
  for (const id of events.keys()) {
    const { count } = await db().from('event_registrations').select('id', { count: 'exact', head: true }).eq('event_id', id).eq('status', 'reserved');
    seatsTaken.set(id, count || 0);
  }

  let membership: Line | null = null;
  const seen = new Set<string>();
  for (const raw of list) {
    const id = String(raw.id || '');
    const qty = Math.max(1, Math.min(20, Math.floor(Number(raw.qty) || 1)));
    const variant = String(raw.variant || '');
    const key = id + '|' + variant;
    if (seen.has(key)) continue; seen.add(key);

    if (id.startsWith('event:')) {
      const e = events.get(id.slice(6));
      if (!e || e.status !== 'scheduled') { problems.push('One event in your cart is no longer available, so it was removed.'); continue; }
      if (new Date(e.starts_at) <= new Date()) { problems.push(`${e.title} has already started, so it was removed.`); continue; }
      if (myEvents.has(e.id)) { problems.push(`You already have a seat for ${e.title} on ${fmtDay(e.starts_at)}.`); continue; }
      if (e.capacity && (seatsTaken.get(e.id) || 0) >= e.capacity) { problems.push(`${e.title} on ${fmtDay(e.starts_at)} is full.`); continue; }
      // One seat per account: each seat belongs to the person signed in.
      const line: Line = { key, kind: 'event', ref: e.id, name: `${e.title}, ${fmtDay(e.starts_at)}`, variant: e.place, unit_cents: e.price_cents, qty: 1, discount_cents: 0, line_cents: e.price_cents, note: '', paid_with: 'card' };
      if (firstFree) { line.discount_cents = e.price_cents; line.note = 'First session free'; line.paid_with = 'first_free'; firstFree = false; }
      else if (credits > 0) { line.discount_cents = e.price_cents; line.note = 'Paid with 1 session credit'; line.paid_with = 'credit'; credits--; creditsUsed++; }
      else if (member && memberSeatsThisMonth < MEMBER_SEATS_PER_MONTH) { line.discount_cents = Math.round(e.price_cents / 2); line.note = 'Member 50% off'; line.paid_with = 'member'; memberSeatsThisMonth++; }
      line.line_cents = line.unit_cents - line.discount_cents;
      lines.push(line);
      continue;
    }

    const p: any = products.find((x: any) => x.id === id);
    if (!p) { problems.push('One item in your cart is no longer sold, so it was removed.'); continue; }

    if (p.recurring) {
      if (member) { problems.push('You already have an active membership. Manage it from your account.'); continue; }
      membership = { key, kind: 'membership', ref: p.id, name: p.name, variant: 'Billed monthly', unit_cents: p.price, qty: 1, discount_cents: 0, line_cents: p.price, note: 'Renews monthly until you cancel' };
      lines.push(membership);
      continue;
    }
    if (p.variants) {
      const v = p.variants.find((x: any) => x.name === variant);
      if (!v) { problems.push(`Pick an option for ${p.name}.`); continue; }
      lines.push({ key, kind: 'plan', ref: p.id, name: p.name, variant: v.name, unit_cents: v.price, qty, discount_cents: 0, line_cents: v.price * qty, note: '' });
      continue;
    }
    lines.push({ key, kind: p.id === 'one-on-one' ? 'one_on_one' : 'plan', ref: p.id, name: p.name, variant: p.unit ? `${qty} ${p.unit}${qty > 1 ? 's' : ''}` : '', unit_cents: p.price, qty, discount_cents: 0, line_cents: p.price * qty, note: '' });
  }

  const today = lines.filter((l) => l.kind !== 'membership');
  const subtotal = today.reduce((n, l) => n + l.unit_cents * l.qty, 0);
  const discount = today.reduce((n, l) => n + l.discount_cents, 0);
  return {
    lines, problems, subtotal, discount, total: subtotal - discount,
    creditsUsed, creditBalance: balance, membership, recurringCents: membership ? membership.unit_cents : 0,
    firstFreeAvailable, isMember: !!member,
  };
}

export const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric' });
export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
export const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
