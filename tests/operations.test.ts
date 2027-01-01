import test from 'node:test';
import assert from 'node:assert/strict';
import { commonFields, contactCheck, fixtures, input, stockCheck } from '../src/lib/operations';
import { exportReport, isIssue } from '../src/lib/sellerChecks';

const crm = (s: string) => input('Record ID,Email,Region\n' + s,'contacts',0);
const base = crm('001,ada@example.com,North\n002,bee@example.com,South');
const region = [{current:'Region',incoming:'Region'}];
const check = (s: string) => contactCheck(base,crm(s),region).rows;
const snap = (s: string) => input('SKU,Location,On hand (current)\n' + s,'stock',0);
const count = (s: string) => input('SKU,Location,Counted\n' + s,'stock',1);

test('HubSpot example shows overwrite, fill, disagreement and absent email', () => {
  const [a,b] = fixtures.contacts.map((s,i) => input(s,'contacts',i));
  const result = contactCheck(a,b,commonFields(a,b));
  assert.deepEqual(result.rows.map(r => r[0]),['Overwrite risk','Fill blank','Email conflict','No email match']);
  assert.deepEqual(result.rows[0].slice(1),['1','1','001','Region','West','East']);
  assert.equal(result.rows.filter(isIssue).length,3);
});

test('ID and email cannot silently resolve to different contacts', () => {
  assert.equal(check('001,bee@example.com,West')[0][0],'Email conflict');
  assert.equal(check('1,ada@example.com,West')[0][0],'ID conflict');
  assert.equal(check('01,,West')[0][0],'Unknown ID');
  assert.equal(check(',,West')[0][0],'Missing identifier');
  assert.equal(check(',BAD,West')[0][0],'Check identifier');
  assert.equal(check('001,ADA@example.com,North')[0][0],'Matched');
});
test('mixed identifier collisions and duplicate keys cannot generate proposed changes', () => {
  assert.deepEqual(check('001,,One\n,ada@example.com,Two').map(r=>r[0]),['Repeated target','Repeated target']);
  assert.ok(check(',ADA@example.com,One\n,ada@example.com,Two').every(row=>row[0]==='Duplicate import'));
  const dirty = crm('001,ada@example.com,North\n001,bee@example.com,South');
  assert.equal(contactCheck(dirty,crm('001,,Test'),region).rows[0][0],'Ambiguous export');
});

test('blank cells, explicit renamed fields and formula-like text', () => {
  assert.equal(check('001,,')[0][0],'Matched');
  assert.equal(check('001,,  ')[0][0],'Whitespace only');
  const proposal = input('Email,Area\nada@example.com,=value','contacts',1);
  const r = contactCheck(base,proposal,[{current:'Region',incoming:'Area'}]);
  assert.match(exportReport(r), /'=value/);
  assert.throws(()=>contactCheck(base,proposal,region));
  assert.throws(()=>contactCheck(base,crm('001,,A'),[...region,...region]));
  assert.throws(()=>contactCheck(base,proposal,[]));
});

test('stocktake example preserves location boundaries and holds stale quantities', () => {
  const [a,b,c] = fixtures.stock.map((s,i)=>input(s,'stock',i));
  const report = stockCheck(a,b,c);
  assert.deepEqual(report.rows.map(r=>r[0]),['Shortage','Matched','Stock changed','Uncounted','Missing snapshot']);
  assert.equal(report.rows[2][6],'');
  assert.equal(report.rows[0][6],'-2');
  assert.match(exportReport(report), /12,10,12,-2,/);
});
test('missing, zero, negative and nonnumeric counts remain distinct', () => {
  const a = snap('01,A,2\n02,A,2\n03,A,2\n04,A,Not stocked\n05,A,-2\n06,A,1');
  const b = count('01,A,0\n02,A,\n03,A,-1\n04,A,0\n05,A,0');
  const rows = stockCheck(a,b).rows;
  assert.deepEqual(rows.map(r=>r[0]),['Shortage','Invalid count','Invalid count','Check snapshot','Surplus','Uncounted']);
  assert.equal(rows[4][5],'2');
});
test('duplicate counts keep every reference and suppress variance', () => {
  const r = stockCheck(snap('A,East,10'),count('A,East,3\nA,East,7'));
  assert.deepEqual(r.rows[0],['Duplicate key','A','East','10','','','S 1 / C 1,2']);
  assert.throws(()=>stockCheck(snap('A,East,10'), count(' A,East,10')), /outer spaces/);
});
test('composite identity survives embedded delimiters, refresh missing keys and location case', () => {
  const a = snap('A|B,C,2\nA,B|C,1');
  const b = count('A|B,C,2\nA,B|C,1');
  const c = snap('A|B,C,2\nA,B|c,1');
  assert.deepEqual(stockCheck(a,b,c).rows.map(r=>r[0]),['Matched','Missing refresh','Missing snapshot']);
});
test('file and schema limits are explicit', () => {
  assert.throws(()=>input('Email,Email\nx,y','contacts',0));
  assert.throws(()=>input('Email,Name','contacts',0));
  assert.throws(()=>count('A,North,2\n'.repeat(20001)),/Split/);
  assert.throws(()=>stockCheck(snap('X,Y,1'),{...count('X,Y,1'),quantity:'SKU'}),/distinct/);
});
