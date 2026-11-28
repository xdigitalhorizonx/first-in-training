// Wires every [data-add] button to the demo cart. The button carries the product as data attributes;
// a sibling [data-variant] select (same form) overrides name/price for multi-option products.
import { cart } from './store.js';
import { money } from '../data/products.js';
export function bindAdd() {
  document.querySelectorAll('form[data-add]').forEach((form) => {
    const sel = form.querySelector('[data-variant]');
    const price = form.querySelector("[data-price]") || document.querySelector("[data-price]");
    const paint = () => { if (sel && price) price.textContent = money(Number(sel.selectedOptions[0].dataset.cents)); };
    sel?.addEventListener('change', paint); paint();
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = form.dataset;
      const opt = sel?.selectedOptions[0];
      const qty = Math.max(1, Math.min(20, Number(form.querySelector('[name=qty]')?.value) || 1));
      cart.add({ id: d.id, name: d.name, variant: opt ? opt.value : '', price: opt ? Number(opt.dataset.cents) : Number(d.cents), qty, img: d.img, url: d.url, recurring: d.recurring === '1' });
      const out = form.querySelector('[data-added]');
      if (out) out.innerHTML = `Added to your cart. <a href="/cart">View cart</a>`;
    });
  });
}
