export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const fail = (status: number, message: string) => { throw new HttpError(status, message); };

// Wraps a route so thrown HttpErrors become JSON replies and anything else is logged, not leaked.
export const route = (fn: (ctx: any) => Promise<Response>) => async (ctx: any) => {
  try { return await fn(ctx); }
  catch (e: any) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('[api]', ctx?.url?.pathname, e);
    return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  }
};

export async function body<T = any>(request: Request): Promise<T> {
  try { return (await request.json()) as T; } catch { fail(400, 'Bad request.'); throw 0; }
}

export const isEmail = (s: unknown) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim()) && s.length <= 254;
export const clean = (s: unknown, max = 200) => (typeof s === 'string' ? s.trim().slice(0, max) : '');
