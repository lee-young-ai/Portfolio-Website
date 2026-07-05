// @ts-check
import { defineConfig } from 'astro/config';
import icon from 'astro-icon';

export default defineConfig({
  output: 'static',
  site: 'https://lee-young.pages.dev', // fixed production URL; update if custom domain added
  integrations: [icon()],
  build: { inlineStylesheets: 'auto' },
});
