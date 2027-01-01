import type { APIRoute } from 'astro';
import { examplePack } from '../../lib/transferExamples';

export const prerender = true;
export function getStaticPaths() {
  return ['lookup','mapper'].map(pack=>({params:{pack}}));
}

export const GET: APIRoute = ({params})=>new Response(examplePack(params.pack as 'lookup'|'mapper'),{
  headers:{'Content-Type':'application/zip'},
});
