import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import remarkArchi from './src/plugins/remark-archi.mjs';

const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site: process.env.SITE_URL || 'https://mannamsaianitha.github.io',
  base,
  integrations: [react(), mdx()],
  markdown: {
    remarkPlugins: [remarkArchi],
    shikiConfig: { theme: 'tokyo-night' },
  },
});
