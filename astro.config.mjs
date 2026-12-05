import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
// Marketing pages stay static. Routes with `export const prerender = false` (api/*, events, admin) run on Vercel functions.
export default defineConfig({
  site: 'https://www.firstintraininglv.com',
  trailingSlash: 'never',
  output: 'static',
  adapter: vercel(),
  build: { format: 'directory', inlineStylesheets: 'always' },
  integrations: [sitemap({ filter: (p) => !/\/(cart|checkout|account|order-confirmed|admin)/.test(p) })],
});
