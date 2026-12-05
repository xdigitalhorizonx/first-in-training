import { route, json, body } from '../../../lib/http';
import { currentUser } from '../../../lib/supabase';
import { priceCart } from '../../../lib/pricing';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const b = await body(request);
  const u = await currentUser(request);
  return json(await priceCart(b.items, u?.id ?? null, { useCredits: !!b.useCredits }));
});
