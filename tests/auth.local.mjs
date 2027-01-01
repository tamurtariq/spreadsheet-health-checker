// Run with a local Wrangler preview on 8794 and the initial local D1 migration applied.
// Only synthetic, single-use data goes to the local database. No mail is sent.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';

const origin = 'http://127.0.0.1:8794';
let cookie = '';
async function call(path, body, status = 200, from = origin) {
  const response = await fetch(origin + '/api/' + path, {
    method: body ? 'POST' : 'GET', redirect: 'error',
    // Avoid reusing a socket closed by the local Wrangler proxy after a rejected request.
    headers: { connection: 'close', origin: from, cookie, 'Content-Type': 'application/json' },
    body: body && Object.keys(body).length ? JSON.stringify(body) : undefined,
  });
  assert.equal(response.status, status, path + ' HTTP ' + response.status);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const set = response.headers.get('set-cookie');
  if (set) {
    assert.match(set, /HttpOnly/i);
    assert.match(set, /Secure/i);
    cookie = set.split(';')[0];
  }
  return response.json();
}

const seed = randomBytes(12).toString('hex');
const token = randomBytes(32).toString('hex');
const hash = createHash('sha256').update(token).digest('hex');
const sql = `INSERT INTO users VALUES ('${seed}', '${seed}@example.invalid', 0);
 INSERT INTO magic_links VALUES ('${hash}', '${seed}@example.invalid', ${Date.now()+120000}, 0);
 INSERT INTO scan_counters VALUES ('${seed}', 3, 0);`;
execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute',
  'spreadsheet-health-checker', '--local', '--command', sql], { stdio: 'ignore' });

assert.equal((await call('auth/me')).user, null);
assert.equal((await call('scans/track', {})).tracked, false);
await call('auth/magic-link', { email: 'invalid' }, 400);
await call('auth/verify', { token }, 403, 'https://example.invalid');
await call('auth/verify', { token });
const me = await call('auth/me');
assert.equal(me.user.id, seed);
assert.equal(me.usage.scansUsed, 0);
await call('auth/verify', { token }, 400);
assert.equal((await call('scans/track', {})).usage.scansUsed, 1);
await Promise.all([call('scans/track', {}), call('scans/track', {})]);
await call('scans/track', {}, 403);
assert.deepEqual((await call('auth/me')).usage, { scansUsed: 3, scansRemaining: 0, scansLimit: 3 });
const prior = cookie;
await call('auth/logout', {});
cookie = prior;
assert.equal((await call('auth/me')).user, null);
console.log('Passed guest, verification, replay, rollover, shared quota, cap and logout checks.');
