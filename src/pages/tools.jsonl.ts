import type { APIRoute } from 'astro';
import { toolCatalog } from '../lib/catalog';

export const prerender = true;

export const GET: APIRoute = ({ site }) => new Response(
  toolCatalog(site!.origin).map(item => JSON.stringify(item)).join('\n') + '\n',
  { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } },
);
