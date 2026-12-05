// FIT cart (this browser, works signed out) + real accounts (Supabase).
// The cart only lists what someone wants; the server re-prices everything at checkout.
const K = { cart: 'fit.cart.v1' };

const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

export const money = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

/* ---------- Cart ---------- */
export const cart = {
  items() { return read(K.cart, []); },
  count() { return this.items().reduce((n, i) => n + i.qty, 0); },
  subtotal() { return this.items().reduce((n, i) => n + i.price * i.qty, 0); },
  add(item) {
    const items = this.items();
    const key = item.id + '|' + (item.variant || '');
    const hit = items.find((i) => i.key === key);
    const single = String(item.id).startsWith('event:') || !!item.recurring; // one seat / one membership per account
    if (single) item.qty = 1;
    if (hit) hit.qty = single ? 1 : Math.min(hit.qty + (item.qty || 1), 20);
    else items.push({ key, id: item.id, name: item.name, variant: item.variant || '', price: item.price, qty: item.qty || 1, img: item.img || '', url: item.url || '', recurring: !!item.recurring });
    write(K.cart, items); emit('cart:change', items);
  },
  setQty(key, qty) {
    let items = this.items();
    items = qty <= 0 ? items.filter((i) => i.key !== key) : items.map((i) => (i.key === key ? { ...i, qty: (String(i.id).startsWith('event:') || i.recurring) ? 1 : Math.min(qty, 20) } : i));
    write(K.cart, items); emit('cart:change', items);
  },
  clear() { write(K.cart, []); emit('cart:change', []); },
};

/* ---------- Accounts (Supabase) ---------- */
import { sb, sbReady, api } from './sb.js';
let me = null; // { id, email, name }
const toMe = (u) => (u ? { id: u.id, email: u.email, name: (u.user_metadata && u.user_metadata.full_name) || u.email } : null);
if (sb) {
  sb.auth.getSession().then(({ data }) => { me = toMe(data.session && data.session.user); emit('auth:change', me); });
  sb.auth.onAuthStateChange((_e, s) => { const next = toMe(s && s.user); if ((next && next.id) !== (me && me.id)) { me = next; emit('auth:change', me); } });
}
export const auth = {
  ready: sbReady,
  current() { return me; },
  async user() { if (!sb) return null; const { data } = await sb.auth.getSession(); me = toMe(data.session && data.session.user); return me; },
  async signUp({ name, email, password, phone }) {
    if (!sb) throw new Error('Accounts are not connected yet.');
    await api('/api/auth/signup', { name, email, password, phone });
    return this.signIn({ email, password });
  },
  async signIn({ email, password }) {
    if (!sb) throw new Error('Accounts are not connected yet.');
    const { data, error } = await sb.auth.signInWithPassword({ email: String(email || '').trim().toLowerCase(), password: password || '' });
    if (error) throw new Error(/invalid/i.test(error.message) ? 'Email or password is wrong.' : error.message);
    me = toMe(data.user); emit('auth:change', me); return me;
  },
  async forgot(email) { return api('/api/auth/forgot', { email }); },
  async signOut() { if (sb) await sb.auth.signOut(); me = null; emit('auth:change', null); },
};

/* ---------- Header badges ---------- */
export function bindHeader() {
  const paint = () => {
    const n = cart.count();
    document.querySelectorAll('[data-cart-count]').forEach((el) => { el.textContent = n; el.dataset.n = n; });
    const u = auth.current();
    document.querySelectorAll('[data-account-label]').forEach((el) => { el.textContent = u ? 'Account: ' + u.name : 'Sign in'; });
  };
  paint();
  window.addEventListener('cart:change', paint);
  window.addEventListener('auth:change', paint);
  window.addEventListener('storage', paint);
}
