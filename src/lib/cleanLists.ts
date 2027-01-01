import type { Sheet } from './batchCsv';
import { csvExports } from './csvExports';

export type ListPlan = { mode:'merge'|'subtract'; key:number; second:number; fold:boolean };

function column(sheet: Sheet, i: number) {
  if (!Number.isInteger(i) || !sheet?.headers[i]) throw Error('Choose the matching column in each file.');
}

export function cleanLists([source, exclusions]: Sheet[], plan: ListPlan, progress = (_ratio:number)=>{}) {
  const { key, second, fold } = plan;
  const merge = plan.mode === 'merge';
  column(source,key);
  if (!merge) column(exclusions,second);
  else if (second !== -1) {
    column(source,second);
    if (second === key) throw Error('Choose two different matching columns.');
  }
  const normalize = (text:string) => fold ? text.trim().toLowerCase() : text;
  function value(text:string) {
    if (!text.trim() || (!fold && text.trim() !== text)) return '';
    return normalize(text);
  }
  const downloads = csvExports();
  const main = downloads.output(source.headers,true);
  const held = downloads.output(source.headers,true);
  const audit = downloads.output(['Source record','Output record','Set aside record','Decision',
    merge ? 'First source record in group' : 'First exclusion record',
    merge ? 'Group size' : 'Exclusion matches','Conflicting column numbers'],true);
  let written = 0, excluded = 0, review = 0, combined = 0;
  function hold(row:string[], i:number, decision:string, first='', count='', conflicts='') {
    held.append(row);
    if (decision === 'Excluded') excluded++;
    else review++;
    audit.append([String(i+1),'',String(excluded+review),decision,first,count,conflicts]);
  }
  if (!merge) {
    const index = new Map<string,{ first:number; count:number }>();
    exclusions.rows.forEach((row,i)=>{
      const id = value(row[second]);
      if (!id) throw Error('Exclusion record '+(i+1)+' has a blank or padded key. Fix the list before exporting.');
      const entry = index.get(id);
      if (entry) entry.count++;
      else index.set(id,{ first:i+1,count:1 });
    });
    source.rows.forEach((row,i)=>{
      const id = value(row[key]);
      const hit = index.get(id);
      if (!id) hold(row,i,'Invalid key');
      else if (hit) hold(row,i,'Excluded',String(hit.first),String(hit.count));
      else {
        main.append(row);
        audit.append([String(i+1),String(++written),'','Kept','','0',''],false);
      }
      if (i%5000 === 4999) progress((i+1)/source.rows.length);
    });
  } else {
    // Decide a whole group before emitting any member, including non-adjacent duplicates.
    type Group = { first:number; count:number; row:string[]; conflicts:Set<number>; output?:number };
    const groups = new Map<string,Group>();
    const members = source.rows.map((row,i)=>{
      const parts = second === -1 ? [value(row[key])] : [value(row[key]),value(row[second])];
      if (parts.includes('')) return;
      const id = JSON.stringify(parts);
      const group = groups.get(id);
      if (!group) {
        const item: Group = { first:i+1, count:1, row:row.slice(), conflicts:new Set<number>() };
        groups.set(id,item);
        return item;
      }
      group.count++;
      row.forEach((v,j)=>{
        if (j === key || j === second || !v.trim()) return;
        if (!group.row[j].trim()) group.row[j] = v;
        else if (group.row[j] !== v) group.conflicts.add(j+1);
      });
      return group;
    });
    source.rows.forEach((row,i)=>{
      const group = members[i];
      if (!group) hold(row,i,'Invalid key');
      else {
        const first = String(group.first), size = String(group.count);
        if (group.conflicts.size) hold(row,i,'Conflict',first,size,[...group.conflicts].join(' | '));
        else {
          if (!group.output) {
            main.append(group.row);
            group.output = ++written;
          } else combined++;
          audit.append([String(i+1),String(group.output),'',group.count>1 ? 'Merged' : 'Kept',first,size,''],false);
        }
      }
      if (i%5000 === 4999) progress((i+1)/source.rows.length);
    });
  }
  return { written, combined, excluded, review, protectedCells:downloads.protectedCells,
    file:main.finish(), held:held.finish(), report:audit.finish(),
    preview:main.preview, exceptions:audit.preview, heldPreview:held.preview };
}
export type ListResult = ReturnType<typeof cleanLists>;
