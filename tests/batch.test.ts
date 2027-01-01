import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { batchOutput, parseBatch } from '../src/lib/batchCsv';

const sheet = (s:string,name='test.csv')=>parseBatch(name,s);
const split = (s:string, rows=3, keys:string[]=[], bytes=50000)=>
  batchOutput([sheet(s)],{safe:true,split:{rows,keys,bytes}});
const orders = 'Order,Item\n001,a\n001,b\n002,c\n002,d\n003,e';

test('grouped split is lossless and the manifest agrees with the decompressed files',async()=>{
  const r=split(orders,3,['Order']);
  assert.deepEqual(r.parts.map(p=>[p.start,p.end]),[[1,2],[3,5]]);
  const files=unzipSync(new Uint8Array(await r.file.arrayBuffer()));
  const rows=r.parts.flatMap(p=>{
    assert.equal(files[p.name].length,p.bytes);
    assert.ok(strFromU8(files['manifest.txt']).includes([p.name,p.start,p.end,p.end-p.start+1,p.bytes].join('\t')));
    return sheet(strFromU8(files[p.name])).rows;
  });
  assert.deepEqual(rows,sheet(orders).rows);
  assert.equal(split(orders).parts[0].end,3);
});

test('exact UTF-8 bytes include CRLF, escaped quotes, headers and embedded line breaks',async()=>{
  const one='id,note\r\n1,"😀, ""a""\r\né"\r\n';
  const n=Buffer.byteLength(one);
  const data=one+'2,b\r\n';
  const r=split(data,5,[],n);
  assert.equal(r.parts.length,2);
  assert.equal(r.parts[0].bytes,n);
  const zip=unzipSync(new Uint8Array(await r.file.arrayBuffer()));
  assert.equal(strFromU8(zip['part-001.csv']),one);
  assert.throws(()=>split(data,5,[],n-1),/Records 1–1/);
});

test('interleaved keys extend the block transitively and never reorder or overflow',()=>{
  const data='id,a\n1,x\n2,y\n1,z\n3,w\n2,v\n4,q';
  assert.throws(()=>split(data,4,['id']),/at least 5 rows/);
  assert.equal(split(data,5,['id']).parts[0].end,5);
  assert.throws(()=>split(data,5,['id','id']),/distinct/);
  assert.throws(()=>split('id,a\n1,x\n ,y',1,['id']),/Record 2/);
  assert.throws(()=>split(orders,0),/limits/);
  assert.throws(()=>split(orders,2,[],5),/bytes/);
});

test('composite groups preserve zeros and distinguish embedded separators',()=>{
  const s='a,b\na|b,c\na,b|c\n1,x\n01,x';
  assert.equal(split(s,1,['a','b']).parts.length,4);
  assert.throws(()=>split('x\n'+'1\n'.repeat(501),1),/500 files/);
});

test('combine aligns aliases, reordered fields, source records and repeats without losing leading zeros',async()=>{
  const a=sheet('id,n\n001,a\n001,a','north.csv'), b=sheet('text,id\n"b,c",002','south.csv');
  const r=batchOutput([a,b],{safe:true,combine:{headers:[a.headers,['n','id']],trace:true,strict:true}});
  assert.equal(r.records,3);
  assert.equal(await r.file.text(),'id,n,Source file,Source record\r\n001,a,north.csv,1\r\n001,a,north.csv,2\r\n002,"b,c",south.csv,1\r\n');
});

test('union creates blanks while strict, duplicate mapping and source collisions fail closed',async()=>{
  const a=sheet('id,x\n001,a'), b=sheet('id,y\n002,b');
  const combine={headers:[a.headers,b.headers],trace:false,strict:false};
  assert.equal(await batchOutput([a,b],{safe:true,combine}).file.text(),'id,x,y\r\n001,a,\r\n002,,b\r\n');
  assert.throws(()=>batchOutput([a,b],{safe:true,combine:{...combine,strict:true}}),/mapped headers/);
  assert.throws(()=>batchOutput([a,b],{safe:true,combine:{...combine,headers:[a.headers,['id','id']]}}),/unique/);
  assert.throws(()=>batchOutput([a,b],{safe:true,combine:{...combine,trace:true,headers:[['id','Source file'],b.headers]}}),/unique/);
});

test('formula protection includes names and headers, keeps negatives and counts exact output bytes',async()=>{
  const a=sheet('id,=n\n1,=x','+file.csv'), b=sheet('id,=n\n2,-0.5');
  const combine={headers:[a.headers,b.headers],trace:true,strict:true};
  const r=batchOutput([a,b],{safe:true,combine});
  assert.equal(r.protectedCells,3);
  assert.match(await r.file.text(),/id,'=n,Source file,Source record\r\n1,'=x,'\+file.csv,1\r\n2,-0.5/);
  assert.match(await batchOutput([a,b],{safe:false,combine}).file.text(),/1,=x,\+file/);
  assert.throws(()=>split("=x,'=x\n1,2"),/identical/);
  assert.equal(split('id,n\n1,=x').parts[0].bytes,Buffer.byteLength("id,n\r\n1,'=x\r\n"));
});

test('rejects malformed, empty and ambiguous inputs before producing partial output',()=>{
  for (const bad of ['id,x\nid,x','id,id\n1,2','id,x\n1','id,x\n1,"bad','id,x\n','id,x\n1,\0']) assert.throws(()=>sheet(bad));
  assert.throws(()=>parseBatch('big','id\n3',{rows:200000,cells:200000}),/200,000/);
  assert.throws(()=>parseBatch('big','id\n3',{rows:10000,cells:1000000}),/1,000,000/);
});
