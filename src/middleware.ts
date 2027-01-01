import { defineMiddleware } from 'astro:middleware';
import { canonicalPath, publishedPosts } from './lib/publicPages.mjs';
import { projects } from './lib/projects';
import { utilities } from './lib/catalog';

// Limit permanent redirects to known public documents. Leave account, API and asset URLs alone.
const documents = new Set([
  '/blog', '/csv-examples', '/vs/manual-review', '/vs/sheetbrain', '/open-source/pageroost/wsl2/',
  ...utilities.map(tool => tool.path),
  ...publishedPosts.map(slug => '/blog/' + slug),
  ...projects.map(project => '/open-source/' + project.slug + '/'),
]);

export const onRequest = defineMiddleware(({ request, url, redirect }, next) => {
  const path = canonicalPath(url.pathname);
  if (['GET', 'HEAD'].includes(request.method) && path !== url.pathname && documents.has(path)) {
    return redirect(path + url.search, 301);
  }
  return next();
});
