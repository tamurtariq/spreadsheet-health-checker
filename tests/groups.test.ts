import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import Papa from 'papaparse';
import { checkGroups, exampleSources, source } from '../src/lib/groupChecks';
import { sample, readTable, reportCsv, review } from '../src/lib/importReview';
import { exportReport } from '../src/lib/csvReport';

test('left join compares both keys with the original row forecast', () => {
  const [a,b] = exampleSources();
  const result = checkGroups('join',a,b);
  assert.deepEqual(result.summary.map(m => m[1]), ['4','5','1','1']);
  assert.deepEqual(result.baseline,{ output: 7, unmatched: 1 });
  assert.deepEqual(result.report.rows.map(r => r[0]),['Matched','Matched','One to many','Left only','Right only']);
  const one = checkGroups('join',{...a,detail:''},{...b,detail:''});
  assert.deepEqual(one.report.rows[0],['Many to many','001','2','2','4','2','1, 2','1, 2']);
});

test('forecast handles a 400 million row join without materializing the product', () => {
  const repeated = source('ID\n' + '007\n'.repeat(20000));
  const r = checkGroups('join', repeated, repeated);
  assert.equal(r.summary[1][1], '400000000');
  assert.equal(r.report.rows.length,1);
  assert.throws(() => source('ID\n' + '007\n'.repeat(20001)), /20,000/);
});

test('exact keys never collide through separators, case folding, or type coercion', () => {
  const a = {...source('id,sku\na|b,c\n01,B\n1,b'),detail:'sku'};
  const b = {...source('id,sku\na,b|c\n1,B'),detail:'sku'};
  assert.deepEqual(checkGroups('join',a,b).report.rows.map(r=>r[0]),['Left only','Left only','Left only','Right only','Right only']);
  assert.throws(()=>checkGroups('join',a,{...b,detail:''}),/second key/);
  assert.throws(()=>checkGroups('join',a,{...b,detail:'id'}),/distinct/);
  assert.throws(()=>checkGroups('join',source('ID\n x'),source('ID\nx')),/Left record 1/);
});

test('equal totals reveal item discrepancies and preserve missing groups', () => {
  const [a,b] = exampleSources();
  const result = checkGroups('totals',a,b);
  assert.deepEqual(result.summary.map(m=>m[1]),['11','11','0','1']);
  assert.deepEqual(result.report.rows[0],['Different total','001','Red','2','1','-1','Yes','1','1']);
  assert.deepEqual(result.report.rows[2],['Matched','002','Green','4','4','0','','3','3, 4']);
  assert.deepEqual(result.report.rows[3].slice(3,6),['2','','']);
});

const amounts = (rows: string) => ({...source('id,n\n'+rows), amount:'n'});

test('exact decimal sums retain negative signs and escape formula-like keys in exports', () => {
  const r = checkGroups('totals',amounts('a,0.1\na,+0.2\n=1,-9007199254740993.123456\nb,0'),
    amounts('a,0.30\n=1,-9007199254740993.123457\nc,0'));
  const data = Papa.parse<string[]>(exportReport(r.report)).data;
  assert.equal(data[1][0],'Matched');
  assert.deepEqual(data[2].slice(1,5),["'=1",'-9007199254740993.123456','-9007199254740993.123457','-0.000001']);
  assert.deepEqual(data.slice(3).map(r=>r[0]),['Left only','Right only']);
});

test('invalid or missing numbers do not silently become zeros', () => {
  for (const n of ['', '1e5', '$12', '5 ', '0.0000001', '1+1', 'NaN']) {
    assert.throws(()=>checkGroups('totals',amounts('x,1'),amounts('x,'+n)),/Right record 1/);
  }
  assert.throws(()=>checkGroups('totals',amounts('x,1'),source('id,n\nx,1')),/distinct/);
});

test('public fixture pack contains the example data and computed expected report', () => {
  const zip = readFileSync('public/examples/csv-import-review.zip');
  const [before,after,patch] = sample.map(readTable);
  for (const text of [...sample,reportCsv(review(before,after,'ID',patch))]) assert.ok(zip.includes(Buffer.from(text)));
});
