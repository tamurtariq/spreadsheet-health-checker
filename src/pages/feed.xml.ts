import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const prerender = true;

function escapeXml(value:string) {
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

export const GET: APIRoute = async ({site})=>{
  const origin = site!.origin;
  const posts = await getCollection('blog',p=>p.data.pubDate<=new Date());
  const items = posts.sort((a,b)=>+b.data.pubDate - +a.data.pubDate).map(({id,data})=>{
    const url = escapeXml(origin+'/blog/'+id);
    return `<item><title>${escapeXml(data.title)}</title><link>${url}</link>
      <guid isPermaLink="true">${url}</guid><pubDate>${data.pubDate.toUTCString()}</pubDate>
      <description>${escapeXml(data.description)}</description></item>`;
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>FOVIQ Tools guides</title><link>${origin}/blog</link>
<atom:link href="${origin}/feed.xml" rel="self" type="application/rss+xml"/>
<description>Worked examples for CSV imports, spreadsheets and developer tools.</description>
<language>en</language>${items.join('\n')}</channel></rss>`,{headers:{'Content-Type':'application/rss+xml; charset=utf-8'}});
};
