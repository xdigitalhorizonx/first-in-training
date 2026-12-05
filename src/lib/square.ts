// Thin Square REST client (no SDK). Docs: https://developer.squareup.com/reference/square
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { env, configured } from './env';
import { fail } from './http';

const VERSION = '2025-01-23';
const base = () => (env.squareEnv() === 'production' ? 'https://connect.squareup.com' : 'https://connect.squareupsandbox.com');

export class SquareError extends Error {
  constructor(public status: number, public errors: any[]) {
    super(errors?.map((e) => e.detail || e.code).join('; ') || `Square ${status}`);
  }
}

export async function sq<T = any>(method: string, path: string, payload?: unknown): Promise<T> {
  if (!configured.square()) fail(503, 'Payments are not connected yet.');
  const r = await fetch(base() + path, {
    method,
    headers: { 'Square-Version': VERSION, Authorization: `Bearer ${env.squareToken()}`, 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const data: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new SquareError(r.status, data.errors || []);
  return data as T;
}

export const idem = () => randomUUID();

// Turn Square's card errors into words a customer understands.
export function friendlyPaymentError(e: unknown) {
  if (!(e instanceof SquareError)) return 'Payment failed. Please try again.';
  const code = e.errors?.[0]?.code || '';
  const map: Record<string, string> = {
    CARD_DECLINED: 'Your card was declined.',
    GENERIC_DECLINE: 'Your card was declined.',
    CVV_FAILURE: 'The security code (CVV) did not match.',
    ADDRESS_VERIFICATION_FAILURE: 'The ZIP code did not match the card.',
    INVALID_EXPIRATION: 'The card expiry date is not valid.',
    INSUFFICIENT_FUNDS: 'The card has insufficient funds.',
    CARD_EXPIRED: 'This card has expired.',
    VERIFY_CVV_FAILURE: 'The security code (CVV) did not match.',
    VERIFY_AVS_FAILURE: 'The ZIP code did not match the card.',
    TRANSACTION_LIMIT: 'This charge is over the card limit.',
  };
  return map[code] || 'Payment failed. Please check your card details and try again.';
}

export async function ensureCustomer(p: { id: string; email: string; full_name: string; phone: string; square_customer_id: string | null }) {
  if (p.square_customer_id) return p.square_customer_id;
  const [given, ...rest] = (p.full_name || '').split(' ');
  const res = await sq('POST', '/v2/customers', {
    idempotency_key: `cust-${p.id}`,
    email_address: p.email,
    given_name: given || undefined,
    family_name: rest.join(' ') || undefined,
    reference_id: p.id,
  });
  return res.customer.id as string;
}

// Square signs webhooks with HMAC-SHA256 over (notification URL + raw body).
export function verifyWebhook(rawBody: string, signature: string | null) {
  const key = env.squareWebhookKey(), url = env.squareWebhookUrl();
  if (!key || !url || !signature) return false;
  const expected = createHmac('sha256', key).update(url + rawBody).digest('base64');
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
