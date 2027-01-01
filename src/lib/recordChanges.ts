import { formulaLike, type Info, type Sheet } from './batchCsv';
import { csvExports } from './csvExports';

export type ChangePlan = { mode:'update'|'rollback'; key:string; fields:string[] };

export function sharedHeaders(files:Pick<Info,'headers'>[]) {
  return files[0]?.headers.filter(h=>files.every(f=>f.headers.includes(h))) ?? [];
}

function indexRows(sheet:Sheet, key:string) {
  const index = new Map<string,number>();
  const col = sheet.headers.indexOf(key);
  sheet.rows.forEach((row,i)=>{
    const id = row[col];
    if (!id || id.trim() !== id || formulaLike(id)) {
      throw Error(sheet.name+' · Fix the blank, padded or formula-like key at record '+(i+1)+'.');
    }
    const prev = index.get(id);
    if (prev !== undefined) {
      throw Error(sheet.name+' · Duplicate key at records '+(prev+1)+' and '+(i+1)+'. Use a unique identifier.');
    }
    index.set(id,i);
  });
  return index;
}

// The last file always supplies the order and all unselected columns of the result.
export function recordChanges(files:Sheet[], plan:ChangePlan, progress=(_ratio:number)=>{}) {
  const {mode,key,fields} = plan;
  const undo = mode === 'rollback';
  if (files.length !== (undo ? 3 : 2)) throw Error('Choose all required files.');
  const common = sharedHeaders(files);
  if (!common.includes(key)) throw Error('Choose a key shared by every file.');
  if (!fields.length || new Set(fields).size !== fields.length || fields.some(h=>h===key || !common.includes(h))) {
    throw Error('Choose at least one shared field other than the key.');
  }
  const target = files[0], after = undo ? files[1] : undefined, current = files[files.length-1];
  const [targets,observed] = files.slice(0,-1).map(f=>indexRows(f,key));
  const now = indexRows(current,key);
  const cols = fields.map(h=>({desired:target.headers.indexOf(h), seen:after?.headers.indexOf(h) ?? -1, live:current.headers.indexOf(h)}));
  const downloads = csvExports();
  const full = downloads.output(current.headers,true);
  const changes = downloads.output([key,...fields],true);
  const report = downloads.output(['Key',undo?'Before row':'Update row',...(undo?['After row']:[]),
    'Current row','Change row','Decision','Changed columns','Review columns','Skipped blank columns'],true);
  let written=0, review=0, cells=0, skipped=0;
  const position = (row:number|undefined)=>row===undefined ? '' : String(row+1);
  const ids = new Set([...now.keys(),...targets.keys(),...(observed?.keys() ?? [])]);
  let done=0;
  for (const id of ids) {
    const from=targets.get(id), seen=observed?.get(id), live=now.get(id);
    const row=live===undefined ? undefined : current.rows[live].slice();
    const changed:number[]=[], conflict:number[]=[], blanks:number[]=[];
    let decision='', output='', issue=false;
    if (!row) { decision='Missing from current'; issue=true; }
    else if (from===undefined) { decision=undo?'Missing from before':'No update supplied'; issue=undo; }
    else if (undo && seen===undefined) { decision='Missing from after'; issue=true; }
    else {
      const desired=target.rows[from];
      const previous=seen===undefined ? undefined : after?.rows[seen];
      for (const col of cols) {
        const wanted=desired[col.desired], value=row[col.live];
        if (wanted===value) continue;
        if (previous) {
          const imported=previous[col.seen];
          if (imported===wanted) continue;
          // Restoring an empty value has different meanings across importers.
          if (value!==imported || !wanted.trim()) { conflict.push(col.live+1); continue; }
        } else if (!wanted.trim()) { blanks.push(col.live+1); skipped++; continue; }
        changed.push(col.live+1);
      }
      if (conflict.length) {
        issue=true;
        decision='Later edit or empty restore value';
        changed.length=0;
      } else if (changed.length) {
        for (const n of changed) row[n-1]=desired[target.headers.indexOf(current.headers[n-1])];
        cells+=changed.length;
        changes.append([id,...cols.map(c=>row[c.live])]);
        output=String(++written);
        decision=undo?'Restore':'Update';
      } else decision=blanks.length ? 'Blank updates skipped' : 'No change';
    }
    if (issue) review++;
    if (row) full.append(row);
    report.append([id,position(from),...(undo?[position(seen)]:[]),position(live),output,decision,
      changed.join(' | '),conflict.join(' | '),blanks.join(' | ')],issue);
    if (++done%5000===0) progress(done/ids.size);
  }
  return {written,review,cells,skipped,protectedCells:downloads.protectedCells,
    file:full.finish(),changes:changes.finish(),report:report.finish(),
    preview:changes.preview,exceptions:report.preview};
}
export type ChangeResult = ReturnType<typeof recordChanges>;
