// Tells the browser which services are connected so pages can show honest "not connected yet" states.
import { json } from '../../lib/http';
import { configured, env } from '../../lib/env';
export const prerender = false;
export const GET = () => json({
  accounts: configured.supabase(),
  payments: configured.square(),
  membership: configured.squareMembership(),
  email: configured.resend(),
  square: configured.square() ? { appId: env.squareAppId(), locationId: env.squareLocation(), env: env.squareEnv() } : null,
});

export const ALL = () => new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'content-type': 'application/json' } });
