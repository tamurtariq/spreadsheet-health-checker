import test from 'node:test';
import assert from 'node:assert/strict';
import { eligible, recover, connectionHelp } from '../src/lib/recovery.mjs';

test('embedded recovery stays a temporary, isolated error document', async () => {
  const response = connectionHelp({html:'<main>Local CSV checks</main>', hash:'example'});
  assert.equal(response.status,503);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  const csp = response.headers.get('content-security-policy')!;
  assert.match(csp,/script-src 'sha256-example';/);
  assert.match(csp,/connect-src 'none'/);
  assert.match(csp,/frame-ancestors 'none'/);
  assert.equal(await response.text(),'<main>Local CSV checks</main>');
});

test('network retry covers public documents and built assets only',()=>{
  const origin='https://tools.foviq.com';
  const testRequest = (path:string, overrides={})=>eligible({
    url:new URL(path,origin).href, mode:'navigate', method:'GET', headers:new Headers(), ...overrides,
  },origin,new Set(['/','/diff']));
  assert.ok(testRequest('/examples/merge.zip',{mode:'no-cors',destination:''}));
  assert.ok(testRequest('/examples/rollback.zip'));
  assert.ok(testRequest('/examples/update.zip'));
  assert.ok(testRequest('/examples/foreign.zip'));
  assert.ok(testRequest('/examples/remap.zip'));
  assert.ok(testRequest('/examples/template.zip'));
  assert.ok(testRequest('/examples/picklist.zip'));
  assert.equal(testRequest('/examples/unlisted.zip'),false);
  assert.equal(testRequest('/examples/subtract.zip',{method:'POST'}),false);
  assert.ok(testRequest('/diff?utm_source=docs'));
  assert.ok(testRequest('/_astro/file.js',{mode:'cors',destination:'script'}));
  for (const path of ['/api/auth/me','/login','/auth/verify','/dashboard','/email-prefs','https://example.net/']) {
    assert.equal(testRequest(path),false);
  }
  assert.equal(testRequest('/',{method:'POST'}),false);
  assert.equal(testRequest('/',{headers:new Headers({Range:'bytes=1-2'})}),false);
  assert.equal(testRequest('/',{mode:'cors'}),false);
});

test('retry two interrupted fetches and preserve the original response',async()=>{
  const waits:number[]=[];
  const request = new Request('https://tools.foviq.com/');
  const expected = new Response('ok');
  let calls = 0;
  const response = await recover(request, async (req:Request)=>{
    assert.equal(req,request);
    if (++calls<3) throw new TypeError('network reset');
    return expected;
  },async (ms:number)=>{waits.push(ms);});
  assert.equal(response,expected);
  assert.deepEqual(waits,[250,900]);
});
test('no loops, retry of HTTP errors or replay after a cancelled load',async()=>{
  const signal = new AbortController();
  const req = new Request('https://tools.foviq.com/',{signal:signal.signal});
  let calls=0;
  const fail = async ()=>{calls++; throw new TypeError('offline');};
  const immediate=async()=>{};
  await assert.rejects(recover(req,fail,immediate),/offline/);
  assert.equal(calls,3);
  const response=await recover(req,async()=>new Response(null,{status:429}),()=>assert.fail());
  assert.equal(response.status,429);
  await assert.rejects(recover(req,fail,async()=>signal.abort()),/offline/);
  assert.equal(calls,4);
});

test('detect a reset after headers and return an intact original response',async()=>{
  const req=new Request('https://tools.foviq.com/examples/rollback.zip');
  let calls=0;
  const headers={'Content-Length':'4','Content-Disposition':'attachment'};
  const expected=new Response('done',{headers});
  const response=await recover(req,async()=>{
    if (++calls===2) return expected;
    const body=new ReadableStream({start(c){c.error(new TypeError('network reset'));}});
    return new Response(body,{headers});
  },async()=>{});
  assert.equal(calls,2);
  assert.equal(response,expected);
  assert.equal(await response.text(),'done');
});

test('retry a chunked script interrupted after its first bytes',async()=>{
  const req=new Request('https://tools.foviq.com/_astro/mod.js');
  let calls=0;
  const response=await recover(req,async()=>{
    if (++calls===2) return new Response('complete');
    return new Response(new ReadableStream({
      start(c){c.enqueue(new Uint8Array([1,2]));},
      pull(c){c.error(new TypeError('interrupted'));},
    }));
  },async()=>{});
  assert.equal(await response.text(),'complete');
  assert.equal(calls,2);
});

test('large unknown-length transfers keep streaming beyond the retry budget',async()=>{
  const req=new Request('https://tools.foviq.com/_astro/script.js');
  let finish!:()=>void;
  const response=new Response(new ReadableStream({start(c){
    c.enqueue(new Uint8Array(524289));
    finish=()=>{c.enqueue(new Uint8Array([1]));c.close();};
  }}));
  assert.equal(await recover(req,async()=>response),response);
  finish();
  assert.equal((await response.arrayBuffer()).byteLength,524290);
});

test('interrupted public HTML is retried and a failed document has an uncached recovery page',async()=>{
  const req={mode:'navigate',destination:'document',method:'GET',signal:new AbortController().signal,
    url:'https://tools.foviq.com/csv-template-validator?secret=private'};
  let calls=0;
  const interrupted=async()=>{
    calls++;
    return new Response(new ReadableStream({start(c){c.error(new TypeError('reset'));}}),
      {headers:{'content-type':'text/html; charset=utf-8'}});
  };
  const response=await recover(req,interrupted,async()=>{});
  assert.equal(calls,3);
  assert.equal(response.status,503);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const body=await response.text();
  assert.match(body,/offline CSV tools/);
  assert.doesNotMatch(body,/secret|private/);
  await assert.rejects(recover({...req,destination:'iframe'},interrupted,async()=>{}),/reset/);
  const upstream=new Response('busy',{status:503});
  assert.equal(await recover(req,async()=>upstream,()=>assert.fail()),upstream);
});
