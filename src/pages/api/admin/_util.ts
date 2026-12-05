// Helpers shared by the /api/admin routes. The leading underscore keeps Astro from turning this into a route.
import { fail } from '../../../lib/http';
import { db } from '../../../lib/supabase';

export const TZ = 'America/Los_Angeles';
export const isId = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export const needId = (s: unknown, what = 'record'): string => { if (!isId(s)) fail(400, `Missing or bad ${what} id.`); return s as string; };

// Load a profile by id or stop with 404. Never trust an id from the browser without this.
export async function profileOr404(id: unknown) {
  const uid = needId(id, 'customer');
  const { data, error } = await db().from('profiles').select('*').eq('id', uid).maybeSingle();
  if (error) throw error;
  if (!data) fail(404, 'That customer no longer exists.');
  return data!;
}

// Offset of Las Vegas wall-clock time from UTC at a given instant, in ms (e.g. -7h in summer).
function tzOffset(ms: number) {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
}

// "2026-12-10" + "18:30" in Las Vegas time -> UTC ISO string. Null if the input is not a real date/time.
export function vegasToUtc(date: unknown, time: unknown): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || '')), t = /^(\d{2}):(\d{2})$/.exec(String(time || ''));
  if (!d || !t || +t[1] > 23 || +t[2] > 59) return null;
  const want = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  if (new Date(want).getUTCDate() !== +d[3]) return null; // e.g. Feb 31
  let guess = want;
  for (let i = 0; i < 3; i++) guess = want - tzOffset(guess);
  return new Date(guess).toISOString();
}

export const sqErr = (e: any) => (e?.errors?.length ? e.errors.map((x: any) => x.detail || x.code).join('; ') : e?.message || 'Square error');
