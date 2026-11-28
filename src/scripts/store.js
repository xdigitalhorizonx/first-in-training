// FIT demo store + demo accounts.
// Everything lives in this browser's localStorage. No payment is taken, no data leaves the device.
const K = { cart: 'fit.cart.v1', users: 'fit.users.v1', session: 'fit.session.v1', orders: 'fit.orders.v1' };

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
    if (hit) hit.qty = Math.min(hit.qty + (item.qty || 1), 20);
    else items.push({ key, id: item.id, name: item.name, variant: item.variant || '', price: item.price, qty: item.qty || 1, img: item.img || '', url: item.url || '', recurring: !!item.recurring });
    write(K.cart, items); emit('cart:change', items);
  },
  setQty(key, qty) {
    let items = this.items();
    items = qty <= 0 ? items.filter((i) => i.key !== key) : items.map((i) => (i.key === key ? { ...i, qty: Math.min(qty, 20) } : i));
    write(K.cart, items); emit('cart:change', items);
  },
  clear() { write(K.cart, []); emit('cart:change', []); },
};

/* ---------- Accounts (demo) ---------- */
async function hash(pw, salt) {
  const data = new TextEncoder().encode(salt + ':' + pw);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const norm = (e) => String(e || '').trim().toLowerCase();

export const auth = {
  current() {
    const s = read(K.session, null);
    if (!s) return null;
    const u = read(K.users, {})[s.email];
    return u ? { email: s.email, name: u.name, phone: u.phone || '', created: u.created } : null;
  },
  async signUp({ name, email, password, phone }) {
    email = norm(email);
    if (!name || name.trim().length < 2) throw new Error('Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
    if (!password || password.length < 8) throw new Error('Use at least 8 characters for the password.');
    const users = read(K.users, {});
    if (users[email]) throw new Error('That email already has a demo account here. Sign in instead.');
    const salt = crypto.getRandomValues(new Uint32Array(2)).join('');
    users[email] = { name: name.trim(), phone: (phone || '').trim(), salt, pw: await hash(password, salt), created: new Date().toISOString() };
    write(K.users, users); write(K.session, { email }); emit('auth:change', this.current());
    return this.current();
  },
  async signIn({ email, password }) {
    email = norm(email);
    const u = read(K.users, {})[email];
    if (!u || (await hash(password || '', u.salt)) !== u.pw) throw new Error('Email or password is wrong.');
    write(K.session, { email }); emit('auth:change', this.current());
    return this.current();
  },
  signOut() { try { localStorage.removeItem(K.session); } catch {} emit('auth:change', null); },
  update({ name, phone }) {
    const s = read(K.session, null); if (!s) return;
    const users = read(K.users, {}); if (!users[s.email]) return;
    if (name) users[s.email].name = name.trim();
    users[s.email].phone = (phone || '').trim();
    write(K.users, users); emit('auth:change', this.current());
  },
  deleteAccount() {
    const s = read(K.session, null); if (!s) return;
    const users = read(K.users, {}); delete users[s.email]; write(K.users, users);
    const orders = read(K.orders, {}); delete orders[s.email]; write(K.orders, orders);
    try { const r = JSON.parse(localStorage.getItem('fit.ready.v1') || '{}'); delete r[s.email]; localStorage.setItem('fit.ready.v1', JSON.stringify(r)); } catch {}
    this.signOut();
  },
};

/* ---------- Orders (demo) ---------- */
export const orders = {
  list(email) { return (read(K.orders, {})[norm(email)] || []).slice().reverse(); },
  place({ email, name, contact, items, notes }) {
    const all = read(K.orders, {});
    const key = norm(email) || '_guest';
    const id = 'FIT-DEMO-' + Date.now().toString(36).toUpperCase().slice(-6);
    const subtotal = items.reduce((n, i) => n + i.price * i.qty, 0);
    const order = { id, placed: new Date().toISOString(), name, contact, items, subtotal, notes: notes || '', status: 'Demo — not charged' };
    (all[key] = all[key] || []).push(order);
    write(K.orders, all);
    try { sessionStorage.setItem('fit.lastOrder', JSON.stringify(order)); } catch {}
    return order;
  },
  last() { try { return JSON.parse(sessionStorage.getItem('fit.lastOrder')); } catch { return null; } },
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
