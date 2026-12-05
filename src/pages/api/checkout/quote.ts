import { route, json, body } from '../../../lib/http';
import { currentUser } from '../../../lib/supabase';
import { priceCart } from '../../../lib/pricing';
export const prerender = false;

export const POST = route(async ({ request }) => {
  const b = await body(request);
  const u = await currentUser(request);
  return json(await priceCart(b.items, u?.id ?? null, { useCredits: !!b.useCredits }));
});

// Any other method: answer 405 instead of letting Astro render an error page.
export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
