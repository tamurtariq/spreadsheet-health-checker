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
assert.equal(project.version, 'v0.2.0');
assert.equal(project.mentions.codeRepository, 'https://github.com/tamurtariq/pageroost-mcp');
assert.ok(html.includes('id="mcp"') && html.includes('href="#mcp"'));
assert.ok(html.includes('v0.2.0 installer includes') && html.includes('workspace editing and export'));
assert.ok(html.includes('One v0.1.3 run') && html.includes('CPU placement stays off by default'));
assert.doesNotMatch(html, /predates file editing|share-v013|0\.1\.3\/examples/);
assert.match(html, /<title>PageRoost v0\.2\.0 .*AI coding agents<\/title>/);
assert.doesNotMatch(html, /v0\.1\.1|noindex|Build and test C projects/i);
assert.ok(html.includes('0.2.0/examples/agent/checkpoint.py'));
for (const profile of ['c','cpp','python','shell']) assert.ok(html.includes(`--runtime ${profile}</code>`));
for (const measurement of ['864.6 MiB', '44.1 MiB', '406.4 ms', '284.0 ms']) assert.ok(html.includes(measurement));
const clip = await fetch(new URL('/pageroost/lifecycle-v013.mp4', origin));
assert.equal(clip.status, 200);
assert.ok(clip.headers.get('content-type')?.startsWith('video/mp4'));
assert.equal(Buffer.from(await clip.arrayBuffer()).toString('ascii', 4, 8), 'ftyp');
assert.match(html, /<video [^>]*controls[^>]*>/);
assert.ok(html.includes('/pageroost/lifecycle-v013.mp4'));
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
for (const guide of ['/blob/main/docs/README.md', '/blob/v0.2.0/docs/install.md#first-build']) {
  assert.ok(html.includes(`href="${project.codeRepository}${guide}"`) && llms.includes(project.codeRepository + guide), guide);
}
assert.ok(html.includes('Sessions stay warm by default') && html.includes('same Linux boot'));
assert.ok(html.includes('0.2.0/examples/python') && html.includes('pageroost doctor --runtime python'));
assert.ok(html.includes(`href="${project.codeRepository}/issues/1"`));
assert.ok(llms.startsWith('# FOVIQ Tools'));
assert.ok(llms.includes(project.description));
assert.ok(llms.includes(project.mentions.codeRepository));
for (const study of ['m34','m35','m36','m37','m38','m39','m40','m41']) {
  const url = project.codeRepository + '/blob/main/docs/' + study + '.md';
  assert.ok(project.subjectOf.some(item => item.url === url));
  assert.ok(html.includes(`href="${url}"`) && llms.includes(url));
}
assert.ok(llms.includes(project.targetProduct.releaseNotes));
assert.ok((await read('/')).includes(project.description));
assert.equal(llms.split(`[PageRoost](${canonical})`).length, 2);
assert.doesNotMatch(llms, /foviq\.com\/(?:login|api|dashboard|auth|email-prefs)/);
console.log('Verified PageRoost metadata, installer, image, four inbound links, sitemap and llms.txt.');

const wslPath = route + 'wsl2/';
const wsl = await read(wslPath);
assert.ok(html.includes('href="' + wslPath + '"'));
assert.ok(wsl.includes('rel="canonical" href="' + canonical + 'wsl2/"'));
assert.equal(sitemap.split('<loc>' + canonical + 'wsl2/</loc>').length, 2);
assert.ok(llms.includes(canonical + 'wsl2/'));
for (const token of ['Ubuntu 24.04.5','Ubuntu 26.04.1','KVM API 12','LoadState','Claude-Code-and-MCP.md','PASS vector length']) assert.ok(wsl.includes(token),token);
assert.equal(wsl.split('<h1').length,2);
console.log('Verified WSL2 guide and host matrix links.');
