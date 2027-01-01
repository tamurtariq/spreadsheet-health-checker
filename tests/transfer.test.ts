import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { parseBatch } from '../src/lib/batchCsv';
import { transferCsv, type Field, type Plan } from '../src/lib/transferCsv';
import { examples, examplePack } from '../src/lib/transferExamples';
import { categories, toolCatalog, utilities } from '../src/lib/catalog';

test('each browser tool appears in one category and all public tool URLs are unique',()=>{
  const paths = utilities.map(t=>t.path);
  assert.equal(new Set(paths).size,paths.length);
  assert.equal(new Set(categories.map(c=>c.id)).size,categories.length);
  assert.ok(categories.every(c=>c.tools.length>0));
  const categoryFor = (path:string)=>categories.find(c=>c.tools.some(t=>t.path===path))?.id;
  assert.equal(categoryFor('/csv-lookup'),'office-tools');
  assert.equal(categoryFor('/csv-column-mapper'),'prepare-csv');
  const catalog = toolCatalog('https://tools.foviq.com');
  assert.equal(new Set(catalog.map(t=>t.url)).size,catalog.length);
  assert.equal(catalog.filter(t=>t.kind==='browser').length,paths.length);
});

const read = (body:string,template=false)=>parseBatch('in.csv',body,undefined,template);
const field = (source:number,required=false,fixed=''): Field=>({source,required,fixed});
const map = (...fields:Field[]):Plan=>({mode:'mapper',safe:true,fields});
const match:Plan = {mode:'lookup',keys:[[0,0]],fields:[1],safe:true};

for (const mode of ['lookup','mapper'] as const) {
  test(mode+' example ZIP reproduces the expected output from supplied files',async()=>{
    const contents = unzipSync(new Uint8Array(await examplePack(mode).arrayBuffer()));
    const input = examples[mode].names.map((n,i)=>read(strFromU8(contents[n]),i===1 && mode==='mapper'));
    const result = transferCsv(input,mode==='lookup' ? {...match,fields:[2]} : map(field(1,true),field(0),field(-2,false,'Lead')));
    assert.equal(await result.file.text(),strFromU8(contents['expected.csv']));
    assert.equal(result.issues,mode==='lookup' ? 3 : 1);
    assert.equal((await result.report.text()).trim().split('\r\n').length,input[0].rows.length+1);
  });
}
test('two keys disambiguate without changing source order or cardinality',async()=>{
  const files = examples.lookup.csv.map(v=>read(v));
  const result = transferCsv(files,{...match,mode:'lookup',keys:[[0,0],[1,1]],fields:[2]});
  assert.equal(result.issues,1);
  assert.deepEqual(result.preview.slice(1).map(r=>r[3]),['12','18','','14']);
  assert.match(await result.report.text(),/3,3,No match,0,/);
});
test('no silent first match or coercion, including padded keys and identical duplicates',async()=>{
  const result = transferCsv([read('K,V\n01,a\n1,b\n1,c\n 1,d\n,b\n2,e'),read('ID,V\n1,Y\n01,X\n01,X\n 1,Z\n,X\n2,')],match);
  assert.equal(result.skipped,2);
  assert.equal(result.issues,3);
  assert.equal(await result.file.text(),'K,V,Lookup 1 · V\r\n01,a,\r\n1,b,Y\r\n1,c,Y\r\n" 1",d,\r\n,b,\r\n2,e,\r\n');
  assert.match(await result.report.text(),/1,1,Multiple matches,2,2 \/ 3/);
  assert.match(await result.report.text(),/6,6,Matched,1,6/);
});
test('mapping uses header only and keeps source references when records fail',async()=>{
  const result = transferCsv([read('A,B\nX,  \nY,003\nZ,0'),read('ID,Tag,Note\nold,ignore,me')],map(field(1,true),field(-2,false,'a,b'),field(-1)));
  assert.equal(await result.file.text(),'ID,Tag,Note\r\n003,"a,b",\r\n0,"a,b",\r\n');
  assert.match(await result.report.text(),/1,,Required value missing,ID\r\n2,1,Included,/);
  assert.equal(result.written+result.issues,3);
});
test('header-only input allowed for templates only, empty output records are reviewed',()=>{
  assert.throws(()=>read('Name'),/data record/);
  const result = transferCsv([read('ID,Note\n03,'),read('Name',true)],map(field(1)));
  assert.equal(result.written,0);
  assert.equal(result.exceptions[1][2],'Empty output row');
});
test('quotes multiline data and protects formulas by default, including audit cells',async()=>{
  const files = [read('A,B\n=1,"a\nb"\nx,'),read('Name,=Note',true)];
  const result = transferCsv(files,map(field(0),field(1,true)));
  assert.equal(await result.file.text(),"Name,'=Note\r\n'=1,\"a\nb\"\r\n");
  assert.match(await result.report.text(),/'=Note/);
  assert.equal(result.protectedCells,3);
  const raw = transferCsv(files,{...map(field(0),field(1,true)),safe:false});
  assert.match(await raw.file.text(),/Name,=Note\r\n=1,/);
  assert.match(await raw.report.text(),/'=Note/);
});
test('reject incomplete mapping, missing selections and repeated keys',()=>{
  const files = [read('A,B\na,b'),read('A,B\na,b')];
  assert.throws(()=>transferCsv(files,map(field(0),field(-3))),/every destination/);
  assert.throws(()=>transferCsv(files,map(field(-1),field(-2))),/source column/);
  assert.throws(()=>transferCsv(files,{...match,fields:[]}),/Select/);
  assert.throws(()=>transferCsv(files,{mode:'lookup',safe:true,fields:[0],keys:[[0,0],[0,1]]}),/distinct/);
});
test('reject formula-induced header collisions and excess output cells',()=>{
  assert.throws(()=>transferCsv([read('X\na'),read("=X,'=X",true)],map(field(0),field(0))),/duplicate headers/);
  const many = {name:'a',headers:['id'],rows:Array(100001).fill(['1'])};
  assert.throws(()=>transferCsv([many,read('a,b,c,d,e,f,g,h,i,j',true)],map(...Array(10).fill(field(0)))),/output cells/);
});
