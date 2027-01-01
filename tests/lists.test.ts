import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBatch } from '../src/lib/batchCsv';
import { cleanLists } from '../src/lib/cleanLists';
import { examples } from '../src/lib/transferExamples';

const sheet = (s:string)=>parseBatch('test.csv',s);
const merge = {mode:'merge',key:0,second:-1,fold:false} as const;
const subtract = {mode:'subtract',key:0,second:0,fold:true} as const;

for (const plan of [merge,subtract]) test(plan.mode+' agrees with downloadable fixture',async ()=>{
  const {csv,expected} = examples[plan.mode];
  const r = cleanLists(csv.map(sheet),plan);
  assert.equal(await r.file.text(),expected.replaceAll('\n','\r\n')+'\r\n');
  assert.equal(r.written+r.excluded+r.review+r.combined,sheet(csv[0]).rows.length);
  assert.equal(sheet(await r.report.text()).rows.length,sheet(csv[0]).rows.length);
  assert.equal(sheet(await r.held.text()).rows.length,3);
});

test('a late conflict holds every group member and reports column numbers', async ()=>{
  const r=cleanLists([sheet('id,x,y\na,1,\nb,0,0\na,,2\na,2,3')],merge);
  assert.equal(r.review,3);
  assert.equal(await r.file.text(),'id,x,y\r\nb,0,0\r\n');
  assert.match(await r.report.text(),/4,,3,Conflict,1,3,2 \| 3/);
});

test('composite keys preserve separators and leading zeros',async ()=>{
  const r=cleanLists([sheet('id,team,x\n1,2|3,1\n1|2,3,2\n01,2|3,3\n1,2|3,\n1,,2')],{...merge,second:1});
  assert.deepEqual([r.written,r.review,r.combined],[3,1,1]);
  assert.match(await r.report.text(),/4,1,,Merged,1,2/);
});

test('normalization applies only to keys and never changes their output spelling',async ()=>{
  const a=sheet('email,x\n Alice ,abc\nalice,ABC\n B ,\nb,1');
  assert.equal(cleanLists([a],merge).review,2);
  const r=cleanLists([a],{...merge,fold:true});
  assert.equal(r.review,2);
  assert.equal(await r.file.text(),'email,x\r\n" B ",1\r\n');
});

test('subtract counts repeated exclusions, keeps duplicates and holds missing keys',async ()=>{
  const r=cleanLists([sheet('a,b\nX,Y\nx,Q\n,z\nnew,a\nnew,b'),sheet('other,id\n1,x\n2,X')],{...subtract,second:1});
  assert.deepEqual([r.written,r.excluded,r.review],[2,2,1]);
  assert.match(await r.report.text(),/2,,2,Excluded,1,2/);
  assert.equal(await r.held.text(),'a,b\r\nX,Y\r\nx,Q\r\n,z\r\n');
});

test('invalid exclusion keys block output and exact mode respects case',()=>{
  const a=sheet('id\nx');
  for(const id of [' x',' ']) assert.throws(()=>cleanLists([a,sheet('id,v\n'+id+',z')],{...subtract,fold:false}),/Exclusion record 1/);
  assert.equal(cleanLists([a,sheet('id\nX')],{...subtract,fold:false}).written,1);
  assert.throws(()=>cleanLists([a],{...merge,second:0}),/different/);
  assert.throws(()=>cleanLists([a],{...merge,key:-1}),/matching column/);
});

test('preserve multiline cells and protect formulas in both output files',async ()=>{
  const r=cleanLists([sheet('id,x\n1,"a,b\nc"\n2,=bad\n3,+bad'),sheet('id\n2')],subtract);
  assert.equal(r.protectedCells,2);
  assert.match(await r.held.text(),/'=bad/);
  assert.match(await r.file.text(),/"a,b\nc"\r\n3,'\+bad/);
});
