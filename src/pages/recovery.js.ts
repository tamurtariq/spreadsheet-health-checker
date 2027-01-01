import type { APIRoute } from 'astro';
import { utilities } from '../lib/catalog';
import { publishedPosts } from '../lib/publicPages.mjs';
import { projects } from '../lib/projects';
import recovery from '../lib/recovery.mjs?raw';

export const prerender = true;
export const GET: APIRoute = () => {
  const paths = [
    '/', '/blog', '/csv-examples', '/open-source/pageroost/wsl2/', ...utilities.map(tool=>tool.path),
    ...publishedPosts.map(slug=>'/blog/'+slug),
    ...projects.map(project=>'/open-source/'+project.slug+'/'),
  ];
  const worker = `${recovery}
const pages = new Set(${JSON.stringify(paths)});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (eligible(event.request, self.location.origin, pages)) event.respondWith(recover(event.request));
});`;
  return new Response(worker, {headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'}});
};
