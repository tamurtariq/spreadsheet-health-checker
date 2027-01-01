import test from 'node:test';
import assert from 'node:assert/strict';
import { source, examples, payouts, prices, exportReport, isIssue } from '../src/lib/sellerChecks';

const deposit = (s: string) => source('Date,Amount\n' + s, 'deposit', 'etsy', false);
const credit = (s: string) => source('Date,Credit\n' + s, 'bank', 'etsy', true);
const supplier = (s: string) => source('SKU,Price\n' + s, 'list', 'shopify', false);
const product = (s: string) => source('URL handle,SKU,Price\n' + s, 'products', 'shopify', true);

test('Etsy example accounts for each unresolved row and the month-end pair', () => {
  const [a,b] = examples.etsy.map((csv,i) => source(csv,'demo','etsy',!!i));
  const {rows} = payouts([a],[b],'USD',5);
  assert.deepEqual(rows.map(r => r[0]),['Matched','Ambiguous','Unsettled','Repeated amount','Repeated amount','Bank only']);
  assert.equal(rows[0][7], '2026-11-02');
  assert.equal(rows[0][5], 'B1 #1');
  assert.equal(rows[1][5], 'B1 #2, B1 #3');
  assert.equal(rows.filter(isIssue).length, 5);
  assert.throws(() => payouts([a],[b],'CAD',5), /currency CAD/);
});

test('exact cents, two months, leap year and inclusive forward window', () => {
  const a = deposit('2024-02-29,"1,001.20"'), b = credit('2024-03-01,1001.2');
  const later = deposit('2024-03-10,1001.21');
  const earlier = credit('2024-03-09,1001.21');
  const result = payouts([a,later],[earlier,b],'USD',1);
  assert.deepEqual(result.rows.map(r => r[0]),['Matched','Unsettled','Bank only']);
  assert.equal(result.rows[0][5],'B2 #1');
  assert.equal(result.rows[1][1],'E2 #1');
  assert.equal(payouts([a],[b],'USD',0).rows[0][0],'Unsettled');
  assert.throws(() => payouts([a],[b],'USD',-1));
});

test('same-day duplicates and repeated amounts never pass as a unique pair', () => {
  const bank = credit('2026-01-02,12');
  for (const date of ['2026-01-01','2026-01-10']) {
    const r = payouts([deposit('2026-01-01,12\n'+date+',12')],[bank],'EUR',3);
    assert.equal(r.rows.length,3);
    assert.ok(r.rows.every(isIssue));
    assert.equal(r.rows[0][0],date.endsWith('01')?'Possible duplicate':'Repeated amount');
  }
});

test('malformed dates, credits, headers and overlapping mappings cannot pass', () => {
  const b = credit('2026-01-01,12');
  for (const row of ['2026-02-29,12','2026-01-01,0','2026-01-01,-1','2026-01-01,1.255','2026-01-01,"1,20"']) {
    assert.throws(() => payouts([deposit(row)],[b],'USD',3));
  }
  const a = deposit('01/01/2026,12');
  assert.throws(() => payouts([a],[b],'USD',1), /date/);
  a.dateFormat='DMY';
  assert.equal(payouts([a],[b],'USD',1).rows[0][0],'Matched');
  a.amount=a.key;
  assert.throws(() => payouts([a],[b],'USD',1), /distinct/);
  assert.throws(() => source('SKU,Price','empty','shopify',true), /data row/);
});

test('repeated candidate lists stay bounded for large files', () => {
  const file = '2026-01-01,12\n'.repeat(20000);
  const r = payouts([deposit(file)],[credit(file)],'USD',5);
  assert.equal(r.rows.length,40000);
  assert.ok(r.rows.every(row => row[6]==='20000' && row[5].length < 60 && isIssue(row)));
});

test('Shopify sample preserves variant ID, handles, image-only rows and exact decimal differences', () => {
  const [a,b] = examples.shopify.map((csv,i) => source(csv,'demo','shopify',!!i));
  const r = prices(a,[b],'USD');
  assert.deepEqual(r.rows.map(row => row[0]),['Matched','Price mismatch','Image row','Store only','List only']);
  assert.deepEqual(r.rows[1].slice(2,8),['MUG-02','mug','002','19.00','21.00','-2.00']);
  assert.equal(r.rows.filter(isIssue).length,3);
  assert.match(exportReport(r), /21\.00,-2,USD/);
  assert.equal(r.rows[2][1],'Store 1 #3');
});

test('per-store scope, zero prices, duplicate targets, blank and padded keys', () => {
  const a = supplier('01,0\n02,1.00\n03,0.10\n03,0.11');
  const b = product('shoe,01,0\nshoe,02,0.90\nshoe,03,0.11\nshoe,,12');
  const c = product('shoe,01,1\nshoe,01,0\nshoe,02 ,2');
  const r = prices(a,[b,c],'EUR');
  assert.deepEqual(r.rows.slice(0,4).map(row=>row[0]),['Matched','Price mismatch','Duplicate list SKU','Check SKU']);
  assert.equal(r.rows[1][7],'-0.10');
  assert.equal(r.rows.filter(row=>row[0]==='Duplicate store SKU').length,2);
  assert.ok(r.rows.some(row=>row[0]==='List only' && row[1]==='Store 2' && row[2]==='02'));
  assert.equal(r.rows.filter(row=>row[0]==='Matched').length,1);
});

test('invalid price and formula-like SKU are safely reported', () => {
  const a = supplier('=2+2,0\nB,1.01');
  const b = product('shoe,=2+2,1\nshoe,B,1.012');
  const r = prices(a,[b],'USD');
  assert.equal(r.rows[1][0],'Invalid price');
  assert.match(exportReport(r), /'=2\+2/);
});
