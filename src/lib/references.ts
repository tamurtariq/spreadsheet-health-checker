import { formulaLike, type Sheet } from './batchCsv';
import { csvExports } from './csvExports';

export type ReferencePlan = { mode:'foreign'|'remap'; child:string; parent:string; oldId?:string; newId?:string };

function column(file:Sheet, name?:string) {
  const index=file.headers.indexOf(name ?? '');
  if (index<0) throw Error('Choose an ID column in each file.');
  return index;
}

function issue(id:string) {
  if (!id.trim()) return 'Blank';
  if (id.trim()!==id) return 'Padded';
  if (formulaLike(id)) return 'Formula-like';
  return '';
}

// Keep a row index only when the ID identifies a single record.
function indexRows(file:Sheet, key:number) {
  const index=new Map<string,number>();
  file.rows.forEach((row,i)=>{
    const id=row[key];
    index.set(id,index.has(id) ? -1 : i);
  });
  return index;
}

export function checkReferences(files:Sheet[], plan:ReferencePlan, progress?:(ratio:number)=>void) {
  const remap=plan.mode==='remap';
  if (files.length!==(remap ? 3 : 2)) throw Error('Check the number and order of files.');
  const children=files[0], parents=files[files.length-1];
  const source=column(children,plan.child), target=column(parents,plan.parent);
  const lookup=indexRows(parents,target);
  const used=new Set<string>();
  const archive=csvExports();
  const ready=archive.output(children.headers,true);
  const held=archive.output(children.headers,true);
  const report=archive.output(['Source row','Source ID','Map row','Target ID','Parent row','Decision'],true);
  const inventory=archive.output(['Parent row','Parent ID','Status'],true);

  const mapping=remap ? files[1] : undefined;
  const oldKey=mapping ? column(mapping,plan.oldId) : -1;
  const newKey=mapping ? column(mapping,plan.newId) : -1;
  if (mapping && oldKey===newKey) throw Error('Choose different old and new ID columns.');
  const oldRows=mapping && indexRows(mapping,oldKey);
  const newRows=mapping && indexRows(mapping,newKey);
  let written=0, unused=0, invalid=0;
  children.rows.forEach((row,i)=>{
    if (i%2000===0) progress?.(i/children.rows.length);
    const id=row[source];
    const problem=issue(id);
    let reason=problem && problem+' source ID';
    let candidate=remap ? '' : id;
    let mapRow='';
    if (!reason && mapping) {
      const match=oldRows?.get(id);
      if (match===undefined) reason='No mapping';
      else if (match<0) reason='Duplicate old ID';
      else {
        mapRow=String(match+1);
        candidate=mapping.rows[match][newKey];
        const replacementIssue=issue(candidate);
        if (replacementIssue) reason=replacementIssue+' replacement ID';
        else if (newRows?.get(candidate)===-1) reason='Repeated replacement ID';
      }
    }
    const parent=reason ? undefined : lookup.get(candidate);
    if (!reason) {
      if (parent===undefined) reason='Missing parent';
      else if (parent<0) reason='Duplicate parent';
    }
    report.append([String(i+1),id,mapRow,candidate,parent!==undefined && parent>=0 ? String(parent+1) : '',reason || 'Verified'],!!reason);
    if (reason) held.append(row);
    else {
      const verified=row.slice();
      verified[source]=candidate;
      ready.append(verified);
      used.add(candidate);
      written++;
    }
  });

  parents.rows.forEach((row,i)=>{
    const id=row[target];
    const problem=issue(id) || (lookup.get(id)===-1 ? 'Duplicate' : '');
    if (problem) invalid++;
    else if (!used.has(id)) unused++;
    inventory.append([String(i+1),id,problem || (used.has(id) ? 'Referenced' : 'Unused')]);
  });
  return {
    written, review:children.rows.length-written, unused, invalid,
    preview:ready.preview, exceptions:report.preview, protectedCells:archive.protectedCells,
    file:ready.finish(), held:held.finish(), report:report.finish(), inventory:inventory.finish(),
  };
}
export type ReferenceResult=ReturnType<typeof checkReferences>;
