// Run with node tests/pageroost.local.mjs http://127.0.0.1:4487 after an Astro preview build.
import assert from 'node:assert/strict';

const origin = process.argv[2] || 'http://127.0.0.1:4487';
const route = '/open-source/pageroost/';
const canonical = 'https://tools.foviq.com' + route;
const read = async (path, type = 'text/html') => {
  const res = await fetch(new URL(path, origin), { redirect: 'error' });
  assert.equal(res.status, 200, path);
  assert.ok(res.headers.get('content-type')?.startsWith(type), path);
  return res.text();
};

const html = await read(route);
assert.equal(html.split('<h1').length, 2);
assert.ok(html.includes(`rel="canonical" href="${canonical}"`));
assert.ok(html.includes(`property="og:url" content="${canonical}"`));
const [schema] = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([^<]+)<\/script>/g)];
assert.ok(schema);
const project = JSON.parse(schema[1]);
assert.equal(project.name, 'PageRoost');
assert.equal(project.url, canonical);
assert.equal(project.codeRepository, 'https://github.com/tamurtariq/pageroost');
assert.equal(project.targetProduct.softwareVersion, project.version);
assert.ok(html.includes(`${project.codeRepository}/releases/download/${project.version}/get-pageroost.sh`));
const imagePath = new URL(project.image).pathname;
const image = await fetch(new URL(imagePath, origin));
assert.equal(image.headers.get('content-type'), 'image/png');
const png = Buffer.from(await image.arrayBuffer());
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
for (const path of ['/', '/open-source/patchtrial/', '/open-source/procbox/', '/open-source/failrecall/']) {
  assert.ok((await read(path)).includes(`href="${route}"`), path);
}
const sitemap = await read('/sitemap-0.xml', 'application/xml');
assert.equal(sitemap.split(`<loc>${canonical}</loc>`).length, 2);
const llms = await read('/llms.txt', 'text/plain');
assert.ok(llms.startsWith('# FOVIQ Tools'));
assert.equal(llms.split(`[PageRoost](${canonical})`).length, 2);
assert.doesNotMatch(llms, /foviq\.com\/(?:login|api|dashboard|auth|email-prefs)/);
console.log('Verified PageRoost metadata, installer, image, four inbound links, sitemap and llms.txt.');
