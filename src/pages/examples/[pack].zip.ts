import type { APIRoute } from 'astro';
import { examplePack, examples } from '../../lib/transferExamples';

export const prerender = true;
export function getStaticPaths() {
  return Object.keys(examples).map(pack=>({params:{pack}}));
}

export const GET: APIRoute = ({params})=>new Response(examplePack(params.pack as keyof typeof examples),{
  headers:{'Content-Type':'application/zip'},
});
