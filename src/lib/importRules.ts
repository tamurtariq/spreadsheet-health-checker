import { formulaLike, type Sheet } from './batchCsv';
import { csvExports } from './csvExports';

export type Template = { mode:'template'; required:string[]; unique:string };
export type Picklist = { mode:'picklist'; field:string; target:string; alias:string; allowBlank:boolean };
export type RulePlan = Template | Picklist;
export const ruleLimit = 256 * 1024;

function requireColumn(headers:string[], key:string) {
  const index=headers.indexOf(key);
  if (index<0) throw Error('Choose an existing column for each rule.');
  return index;
}

function validTemplate(headers:string[], required:string[], unique:string) {
  if (!Array.isArray(required) || required.length>headers.length || new Set(required).size!==required.length ||
      required.some(h=>!headers.includes(h)) || typeof unique!=='string' || (unique && !headers.includes(unique))) {
    throw Error('Required and unique fields must exist in the template.');
  }
  return {mode:'template' as const,required,unique};
}

export function readRules(text:string) {
  const data=JSON.parse(text);
  const headers=data?.headers;
  if (data?.version!==1 || data?.mode!=='template' || !Array.isArray(headers) || !headers.length ||
      headers.length>100 || headers.some(h=>typeof h!=='string' || !h.trim() || h.length>120 || /[\r\n\0]/.test(h)) ||
      new Set(headers).size!==headers.length) throw Error('Choose a FOVIQ template rules file (version 1).');
  return {headers:headers as string[], rules:validTemplate(headers,data.required,data.unique)};
}

export function saveRules(headers:string[], plan:Template) {
  const rules=validTemplate(headers,plan.required,plan.unique);
  return new Blob([JSON.stringify({version:1,headers,...rules},null,2)],{type:'application/json'});
}

export function headerChanges(actual:string[], expected:string[]) {
  const missing=expected.filter(h=>!actual.includes(h));
  const extra=actual.filter(h=>!expected.includes(h));
  return {missing,extra};
}

function templateCheck(source:Sheet, template:Sheet, plan:Template) {
  validTemplate(template.headers,plan.required,plan.unique);
  const {missing,extra}=headerChanges(source.headers,template.headers);
  const fields=plan.required.map(h=>source.headers.indexOf(h));
  const key=plan.unique ? source.headers.indexOf(plan.unique) : -1;
  const seen=new Set<string>(), repeated=new Set<string>();
  if (key>=0) for (const row of source.rows) {
    if (seen.has(row[key])) repeated.add(row[key]);
    seen.add(row[key]);
  }
  const order=template.headers.map(h=>source.headers.indexOf(h));
  return (row:string[])=>{
    if (missing.length || extra.length) return {reason:'Header mismatch'};
    const empty=fields.filter(n=>!row[n].trim()).map(n=>n+1);
    const issues=empty.length ? ['Blank required columns '+empty.join(' / ')] : [];
    if (key>=0) {
      const v=row[key];
      if (!v.trim() || v.trim()!==v || formulaLike(v)) issues.push('Invalid unique ID');
      else if (repeated.has(v)) issues.push('Duplicate ID');
    }
    if (issues.length) return {reason:issues.join(' | ')};
    return {reason:'',output:order.map(n=>row[n]),changed:false};
  };
}

function picklistCheck(source:Sheet, options:Sheet, plan:Picklist) {
  const field=requireColumn(source.headers,plan.field);
  const target=requireColumn(options.headers,plan.target);
  const alias=plan.alias ? requireColumn(options.headers,plan.alias) : -1;
  if (target===alias) throw Error('Choose different option and alias columns.');
  const values=new Map<string,string>();
  function add(value:string, canonical:string, i:number) {
    if (!value.trim() || value!==value.trim() || formulaLike(value)) {
      throw Error('Check blank, padded or formula-like values in options row '+(i+1)+'.');
    }
    if (values.has(value) && values.get(value)!==canonical) {
      throw Error('Conflicting option or alias in options row '+(i+1)+'. Give each spelling one meaning.');
    }
    values.set(value,canonical);
  }
  options.rows.forEach((row,i)=>{
    add(row[target],row[target],i);
    if (alias>=0 && row[alias]!=='') add(row[alias],row[target],i);
  });
  return (row:string[])=>{
    const original=row[field];
    const value=values.get(original);
    if (original==='' && plan.allowBlank) return {reason:'',output:row,changed:false};
    if (value===undefined) return {reason:original.trim() ? 'Unknown option' : 'Blank or whitespace'};
    const output=row.slice();
    output[field]=value;
    return {reason:'',output,changed:value!==original};
  };
}

export function checkImport(files:Sheet[], plan:RulePlan, progress?:(ratio:number)=>void) {
  if (files.length!==2) throw Error('Choose the input and reference file.');
  const [source,reference]=files;
  const check=plan.mode==='template' ? templateCheck(source,reference,plan) : picklistCheck(source,reference,plan);
  const csv=csvExports();
  const ready=csv.output(plan.mode==='template' ? reference.headers : source.headers,true);
  const held=csv.output(source.headers,true);
  const exceptions=csv.output(['Source row','Reason','Value to review'],true);
  const field=plan.mode==='picklist' ? source.headers.indexOf(plan.field) : -1;
  let written=0, changed=0;
  const totals=new Map<string,number>();
  source.rows.forEach((row,i)=>{
    if (i%2000===0) progress?.(i/source.rows.length);
    const result=check(row);
    if (result.output) {
      ready.append(result.output);
      written++;
      if (result.changed) changed++;
    } else {
      held.append(row);
      exceptions.append([String(i+1),result.reason,field<0 ? '' : row[field]]);
      for (const reason of result.reason.split(' | ')) {
        const name=reason.startsWith('Blank required') ? 'Blank required fields' : reason;
        totals.set(name,(totals.get(name) ?? 0)+1);
      }
    }
  });
  const review=source.rows.length-written;
  const summary=[
    'FOVIQ Tools · '+(plan.mode==='template' ? 'CSV template validation' : 'CSV picklist mapping'),
    'Run (UTC) '+new Date().toISOString(), 'Check version 1',
    'Source rows '+source.rows.length, 'Passed '+written, 'Held '+review,
    ...(plan.mode==='template' ? ['Required columns '+plan.required.length,'Unique ID check '+(plan.unique?'on':'off')]
      : ['Values replaced '+changed,'Empty cells allowed '+(plan.allowBlank?'yes':'no')]),
    'Formula-like cells prefixed across CSV downloads '+csv.protectedCells,
    '', 'Rows by issue (one row can have multiple issues)',
    ...Array.from(totals,([name,n])=>name+' · '+n),
    '', 'Checks cover only the supplied files and selected rules. Confirm the destination settings before import.',
  ].join('\r\n');
  return {
    written,review,changed,protectedCells:csv.protectedCells,preview:ready.preview,exceptions:exceptions.preview,
    file:ready.finish(),held:held.finish(),report:exceptions.finish(),summary:new Blob([summary],{type:'text/plain;charset=utf-8'}),
  };
}
export type RuleResult=ReturnType<typeof checkImport>;
