import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReferences, type ReferencePlan } from '../src/lib/references';
import { examples } from '../src/lib/transferExamples';
import { parseBatch } from '../src/lib/batchCsv';

const foreign:ReferencePlan={ mode:'foreign',child:'Company ID',parent:'ID' };
const remap:ReferencePlan={ ...foreign,mode:'remap',oldId:'Old ID',newId:'New ID' };
const sheets=(csv:string[])=>csv.map((text,i)=>parseBatch(i+'.csv',text));

for (const plan of [foreign,remap]) {
  test(plan.mode+' produces exactly the published expected CSV and partitions every row',async()=>{
    const sample=examples[plan.mode];
    const result=checkReferences(sheets(sample.csv),plan);
    assert.equal(await result.file.text(),sample.expected.replaceAll('\n','\r\n')+'\r\n');
    assert.equal(result.written,2);
    assert.equal(result.review,2);
    assert.match(await result.held.text(),/B,00\d\r\nD,00\d/);
    assert.equal(result.unused,plan.mode==='foreign' ? 1 : 0);
    assert.equal(result.invalid,plan.mode==='foreign' ? 2 : 0);
  });
}

test('case and leading zeros matter, children can repeat, parent rows cannot',async()=>{
  const result=checkReferences(sheets(['Company ID\n01\n01\n1\nab\nAB\nc','ID\n01\nab\nc\nc\nx']),foreign);
  assert.equal(result.written,3);
  assert.match(await result.report.text(),/6,c,,c,,Duplicate parent/);
  assert.match(await result.inventory.text(),/5,x,Unused/);
  assert.equal(result.invalid,2);
});

test('remap blocks old duplicates, merged targets, bad links and ambiguous destinations',async()=>{
  const result=checkReferences(sheets(['Company ID\na\nb\nc\nd\ne\nf\ng\nh',
    'Old ID,New ID\na,x\na,x\nb,y\nc,y\nd,z\ne,\nf,=1\ng,t','ID\nx\ny\nz\nz']),remap);
  assert.equal(result.written,0);
  const decisions=await result.report.text();
  for (const reason of ['Duplicate old ID','Repeated replacement ID','Duplicate parent','Blank replacement ID','Formula-like replacement ID','Missing parent','No mapping']) assert.ok(decisions.includes(reason));
  assert.equal(result.exceptions.length,6);
});

test('crosswalk preserves repeated references and unrelated quoted text',async()=>{
  const result=checkReferences(sheets(['Title,Company ID\n"a,b",A\n"more\nlines",A','Old ID,New ID\nA,0002','ID\n0002']),remap);
  assert.equal(await result.file.text(),'Title,Company ID\r\n"a,b",0002\r\n"more\nlines",0002\r\n');
  assert.match(await result.report.text(),/2,A,1,0002,1,Verified/);
});

test('blank, padded and unsafe IDs are held and formula-like values protected',async()=>{
  const result=checkReferences(sheets(['Company ID,Name\n,Ann\n a,B\n=X,C\nok,+Y','ID\n a\n=X\nok']),foreign);
  assert.equal(result.written,1);
  assert.match(await result.held.text(),/'=X,C/);
  assert.match(await result.file.text(),/ok,'\+Y/);
  assert.match(await result.inventory.text(),/Padded/);
  assert.equal(result.invalid,2);
  assert.ok(result.protectedCells>=4);
});

test('missing files and conflicting column selections stop processing',()=>{
  const input=sheets(examples.remap.csv);
  assert.throws(()=>checkReferences(input.slice(1),remap),/number/);
  assert.throws(()=>checkReferences(input,{...remap,oldId:'New ID'}),/different/);
  assert.throws(()=>checkReferences(input,{...remap,parent:'missing'}),/column/);
});
