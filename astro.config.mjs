import { canonicalPath, publishedPosts } from './src/lib/publicPages.mjs';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

const SITE = 'https://tools.foviq.com';

// Authenticated/utility pages aren't content to index - keep the public
// sitemap limited to marketing/tool pages.
const EXCLUDED_FROM_SITEMAP = ['/dashboard', '/login', '/email-prefs', '/auth/verify'];

// blog/[slug].astro is a plain SSR dynamic route (see the comment in that
// file for why it isn't prerendered), so @astrojs/sitemap can't discover
// individual posts from the build manifest the way it does static pages.
const blogPostUrls = publishedPosts.map(slug => `${SITE}/blog/${slug}`);

// Report real editorial dates only. Rebuilding the Worker doesn't change a guide.
const articleDates = new Map(publishedPosts.map(slug => {
  const front = readFileSync(new URL(`./src/content/blog/${slug}.md`, import.meta.url), 'utf8').split(/^---\s*$/m)[1];
  const date = front.match(/^updatedDate: (\d{4}-\d{2}-\d{2})$/m) ?? front.match(/^pubDate: (\d{4}-\d{2}-\d{2})$/m);
  return [`/blog/${slug}`, date?.[1]];
}));

export default defineConfig({
  site: SITE,
  adapter: cloudflare(),
  output: 'server',
  integrations: [
    react(),
    sitemap({
      serialize(item) {
        const path = canonicalPath(new URL(item.url).pathname);
        return { ...item, url: SITE + path, lastmod: articleDates.get(path) };
      },
      customPages: [...blogPostUrls, ...['pageroost','patchtrial','procbox','failrecall'].map(slug => `${SITE}/open-source/${slug}/`)],
      filter: (page) => {
        const path = new URL(page).pathname.replace(/\/$/, '') || '/';
        return !EXCLUDED_FROM_SITEMAP.includes(path);
      },
    }),
  ],
});
