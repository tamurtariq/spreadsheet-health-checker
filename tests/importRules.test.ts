import test from 'node:test';
import assert from 'node:assert/strict';
import { checkImport, readRules, saveRules, headerChanges, type Template, type Picklist } from '../src/lib/importRules';
import { examples } from '../src/lib/transferExamples';
import { parseBatch } from '../src/lib/batchCsv';

const template:Template={mode:'template',required:['Owner'],unique:'ID'};
const picklist:Picklist={mode:'picklist',field:'Stage',target:'Option',alias:'Alias',allowBlank:false};
const files=(csv:string[])=>csv.map((text,i)=>parseBatch(i+'.csv',text,undefined,i===1));

for (const plan of [template,picklist]) {
  test(plan.mode+' matches example and excludes private values from the summary',async()=>{
    const sample=examples[plan.mode];
    const sheets=files(sample.csv);
    const result=checkImport(sheets,plan);
    assert.equal(await result.file.text(),sample.expected.replaceAll('\n','\r\n')+'\r\n');
    assert.equal(result.written,2);
    assert.equal(result.review+result.written,sheets[0].rows.length);
    assert.equal((await result.report.text()).trim().split('\n').length,result.review+1);
    assert.doesNotMatch(await result.summary.text(),/Sam|Owner|Stage|Pending|Closed won|\\.csv/);
  });
}

test('saved rules contain only schema and selections and replay against reordered headers',async()=>{
  const sheets=files(examples.template.csv);
  const text=await saveRules(sheets[1].headers,template).text();
  assert.doesNotMatch(text,/West|Jo|Sam/);
  const saved=readRules(text);
  const result=checkImport([sheets[0],{name:'rules',headers:saved.headers,rows:[]}],saved.rules);
  assert.equal(result.review,3);
  assert.match(await result.held.text(),/East,002,Sam\r\nNorth,002,Kim/);
  assert.match(await result.report.text(),/Blank required columns 3/);
});

test('invalid or incompatible rules are rejected',()=>{
  for (const edits of [{version:2},{headers:['ID','ID']},{required:['Other']},{unique:'Missing'},
      {headers:['ID\n']},{headers:[5]},{mode:'picklist'},{required:'ID'}]) {
    assert.throws(()=>readRules(JSON.stringify({version:1,headers:['ID','Owner'],...template,...edits})));
  }
});

test('unrecognized headers stop every row from passing without dropping fields',async()=>{
  const source='ID,owner\n1,x\n2,y';
  const input=files([source,'ID,Owner']);
  assert.deepEqual(headerChanges(input[0].headers,input[1].headers),{missing:['Owner'],extra:['owner']});
  const result=checkImport(input,template);
  assert.equal(result.written,0);
  assert.equal(await result.held.text(),source.replaceAll('\n','\r\n')+'\r\n');
});

test('blank, padded and unsafe unique IDs are held while leading zeros remain distinct',async()=>{
  const result=checkImport(files(['ID,Owner\n,A\n 1,B\n=2,C\n001,D\n1,E\n2,   ','ID,Owner']),template);
  assert.equal(result.written,2);
  assert.equal(result.review,4);
  assert.match(await result.held.text(),/'=2/);
});

test('aliases are exact, repeated options allow multiple spellings and blank is opt-in',async()=>{
  const input=files(['Deal,Stage\n1,Win\n2,won\n3,Won\n4,\n5, \n6,=A\n7,OK','Option,Alias\nOK,Win\nOK,Won']);
  const result=checkImport(input,{...picklist,allowBlank:true});
  assert.equal(result.changed,2);
  assert.equal(result.written,4);
  assert.equal(result.review,3);
  assert.match(await result.report.text(),/'=A/);
  assert.equal(checkImport(input,picklist).written,3);
});

test('one-column options work without aliases',()=>{
  const result=checkImport(files(['Stage\nOpen\nClosed','Option\nOpen']),{...picklist,alias:''});
  assert.equal(result.written,1);
});

test('conflicting aliases, unsafe options and invalid fields are rejected',()=>{
  for (const data of ['OK,x\nOther,x','OK,x\nx,y','OK, x',' =X,Y',',Empty','OK,=zz']) {
    assert.throws(()=>checkImport(files(['Stage\nx','Option,Alias\n'+data]),picklist),/options row/);
  }
  const input=files(examples.picklist.csv);
  assert.throws(()=>checkImport(input,{...picklist,target:'Alias'}),/different/);
  assert.throws(()=>checkImport(input,{...picklist,field:'Missing'}),/existing/);
});
