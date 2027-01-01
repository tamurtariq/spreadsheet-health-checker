import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBatch } from '../src/lib/batchCsv';
import { recordChanges } from '../src/lib/recordChanges';
import { examples } from '../src/lib/transferExamples';

const parse=(csv:string)=>parseBatch('test.csv',csv);
const update={mode:'update',key:'ID',fields:['Owner','Region']} as const;
const plan={...update,fields:[...update.fields]};
const undo={...plan,mode:'rollback' as const};

for (const p of [plan,undo]) test(p.mode+' matches the sample and preserves current ordering',async()=>{
  const {csv,expected}=examples[p.mode];
  const files=csv.map(parse);
  const r=recordChanges(files,p);
  assert.equal(await r.file.text(),expected.replaceAll('\n','\r\n')+'\r\n');
  assert.equal(r.written,2);
  assert.equal(r.cells,2);
  assert.equal(r.review,1);
  assert.equal(r.skipped,p.mode==='rollback'?0:1);
  assert.equal(parse(await r.report.text()).rows.length,p.mode==='rollback'?3:4);
  assert.deepEqual(parse(await r.changes.text()).rows.map(r=>r[0]),p.mode==='rollback'?['001','003']:['001','002']);
});

test('case, zero padding and missing records are distinct',async()=>{
  const r=recordChanges(['ID,x\n01,A\nb,B\n1,X','ID,x\nB,y\n1,2'].map(parse),{...plan,fields:['x']});
  assert.equal(r.review,2);
  assert.equal(await r.file.text(),'ID,x\r\nB,y\r\n1,X\r\n');
  assert.match(await r.report.text(),/Missing from current/);
});

test('hold entire rollback group if a field changed again or restoration would clear a value',async()=>{
  const r=recordChanges(['ID,Owner,Region\n1,A,B\n2,,N','Region,ID,Owner\nC,1,X\nS,2,K','Owner,Region,ID\nX,D,1\nK,S,2'].map(parse),undo);
  assert.equal(r.review,2);
  assert.equal(r.written,0);
  assert.equal(await r.file.text(),'Owner,Region,ID\r\nX,D,1\r\nK,S,2\r\n');
});

test('restore only selected fields and avoid re-applying a correction',async()=>{
  const [before,after,current]=examples.rollback.csv.map(parse);
  const p={...undo,fields:['Region']};
  const r=recordChanges([before,after,current],p);
  assert.equal(r.written,3);
  assert.match(await r.file.text(),/002,Max,South/);
  assert.equal(recordChanges([before,after,parse(await r.file.text())],p).written,0);
});

test('missing snapshots stay visible without insertions or deletions',async()=>{
  const r=recordChanges(['ID,x\n1,a\n2,b','ID,x\n2,c\n3,x','ID,x\n1,z\n3,x'].map(parse),{...undo,fields:['x']});
  assert.equal(r.review,3);
  assert.equal(await r.file.text(),'ID,x\r\n1,z\r\n3,x\r\n');
  for(const reason of ['before','after','current']) assert.ok((await r.report.text()).includes('Missing from '+reason));
});

test('reject unsafe or nonunique identifiers and ambiguous plans',()=>{
  const files=examples.update.csv.map(parse);
  for (const id of ['', ' A','A ','=1','+2','001']) {
    const bad=parse('ID,Owner,Region\n001,Kim,East\n'+id+',Jo,South');
    assert.throws(()=>recordChanges([files[0],bad],plan),/key/);
  }
  for(const fields of [[],['ID'],['Owner','Owner'],['missing']]) assert.throws(()=>recordChanges(files,{...plan,fields}),/field/);
  assert.throws(()=>recordChanges(files,undo),/files/);
});

test('protect spreadsheet formulas and preserve quoted multiline fields', async()=>{
  const r=recordChanges(['ID,x,y\n1,=5,"text,\nhere"','ID,x,y\n1,X,Y'].map(parse),{...plan,fields:['x','y']});
  assert.equal(r.protectedCells,2);
  assert.equal(await r.file.text(),'ID,x,y\r\n1,\'=5,"text,\nhere"\r\n');
});
