import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync, strFromU8} from 'fflate';
import {publishedPosts} from '../src/lib/publicPages.mjs';

const read = path=>readFile(new URL('../dist/client/'+path,import.meta.url));
const offline = unzipSync(await readFile(new URL('../dist/foviq-csv-offline.zip', import.meta.url)));
const standalone = strFromU8(offline['index.html']);
const recovery = String(await read('recovery.js'));
assert.ok(recovery.includes('Retry the original page'));
assert.ok(!recovery.includes('const embeddedKit = null;'));
assert.ok(Buffer.byteLength(recovery) < 600 * 1024, 'Keep the recovery module bounded');
assert.ok(standalone.includes("connect-src 'none'"));
for (const id of ['review','join','template','picklist','foreign','remap','update','rollback','merge','subtract']) {
  assert.ok(standalone.includes(`id="${id}"`), 'Missing offline tool ' + id);
}
const origin = 'https://tools.foviq.com';
const sitemap = String(await read('sitemap-0.xml'));
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const feed = String(await read('feed.xml'));
const directory = String(await read('llms.txt'));
const tools = String(await read('tools.jsonl')).trim().split('\n').map(line=>JSON.parse(line));
assert.equal(urls.length,new Set(urls).size);
for (const url of urls) {
  const parsed = new URL(url);
  assert.equal(parsed.origin,origin);
  assert.equal(parsed.search,'');
  assert.doesNotMatch(parsed.pathname,/^\/(api|auth|login|dashboard|email-prefs)(\/|$)/);
}
for (const tool of tools) {
  assert.ok(urls.includes(tool.url),tool.url);
  assert.ok(directory.includes(tool.url),tool.url);
}
for (const slug of publishedPosts) {
  const url = origin+'/blog/'+slug;
  assert.ok(urls.includes(url) && directory.includes(url) && feed.includes('<link>'+url+'</link>'),url);
}
assert.ok(urls.includes(origin+'/csv-examples'));
for (const name of ['csv-import-review','lookup','mapper','merge','subtract','update','rollback','foreign','remap','template','picklist']) {
  const pack = unzipSync(await read('examples/'+name+'.zip'));
  assert.ok(strFromU8(pack['expected.csv']).trim().split('\n').length>=3);
  assert.ok(pack['README.txt']);
}
for (const id of ['foviq','join','mapping','import','merge','subtract','update','rollback','foreign','remap','template','picklist']) {
  const png = await read('share/'+id+'.png');
  assert.equal(png.readUInt32BE(16),1200);
  assert.equal(png.readUInt32BE(20),630);
}
console.log('Verified',urls.length,'pages,',tools.length,'tools,',publishedPosts.length,'guides, 11 ZIP files and 12 share cards.');
