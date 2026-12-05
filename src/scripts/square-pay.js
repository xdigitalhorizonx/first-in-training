// Square Web Payments SDK loader + card form. https://developer.squareup.com/docs/web-payments/overview
// mountCard(el, { amountCents }) returns { tokenize() -> { sourceId, verificationToken }, destroy() }.
import { api } from './sb.js';

let cfgP = null;
export const payConfig = () => (cfgP ||= fetch('/api/config').then((r) => r.json()).catch(() => ({})));

function loadSdk(env) {
  const src = env === 'production' ? 'https://web.squarecdn.com/v1/square.js' : 'https://sandbox.web.squarecdn.com/v1/square.js';
  if (window.Square) return Promise.resolve(window.Square);
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = () => res(window.Square); s.onerror = () => rej(new Error('Could not load the payment form. Check your connection and reload.'));
    document.head.appendChild(s);
  });
}

export async function mountCard(el, { amountCents = 0, intent = 'CHARGE', name = '' } = {}) {
  const cfg = await payConfig();
  if (!cfg.payments || !cfg.square) throw new Error('Online payments are not connected yet.');
  const Square = await loadSdk(cfg.square.env);
  const payments = Square.payments(cfg.square.appId, cfg.square.locationId);
  const card = await payments.card();
  await card.attach(el);
  return {
    async tokenize(amountNow) {
      if (typeof amountNow === 'number') amountCents = amountNow;
      const r = await card.tokenize();
      if (r.status !== 'OK') throw new Error((r.errors && r.errors[0] && r.errors[0].message) || 'Check your card details.');
      // Strong customer authentication (3-D Secure) when the bank asks for it.
      let verificationToken;
      try {
        const v = await payments.verifyBuyer(r.token, intent === 'STORE'
          ? { intent: 'STORE', billingContact: { givenName: name || undefined } }
          : { amount: (amountCents / 100).toFixed(2), currencyCode: 'USD', intent: 'CHARGE', billingContact: { givenName: name || undefined } });
        verificationToken = v && v.token;
      } catch { /* verification is optional for most US cards */ }
      return { sourceId: r.token, verificationToken };
    },
    destroy() { try { card.destroy(); } catch {} },
  };
}
export { api };
