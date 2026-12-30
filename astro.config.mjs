import { canonicalPath, publishedPosts } from './src/lib/publicPages.mjs';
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

export default defineConfig({
  site: SITE,
  adapter: cloudflare(),
  output: 'server',
  integrations: [
    react(),
    sitemap({
      serialize: item => ({ ...item, url: SITE + canonicalPath(new URL(item.url).pathname) }),
      customPages: [...blogPostUrls, ...['patchtrial','procbox','failrecall'].map(slug => `${SITE}/open-source/${slug}/`)],
      filter: (page) => {
        const path = new URL(page).pathname.replace(/\/$/, '') || '/';
        return !EXCLUDED_FROM_SITEMAP.includes(path);
      },
    }),
  ],
});
