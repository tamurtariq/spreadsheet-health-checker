import { formulaLike, quoteCsv, type Sheet } from './batchCsv';

export type Field = { source: number; fixed: string; required: boolean };
export type Lookup = { mode: 'lookup'; keys: [number, number][]; fields: number[] };
export type Mapping = { mode: 'mapper'; fields: Field[] };
export type Plan = (Lookup | Mapping) & { safe: boolean };

function validColumn(sheet: Sheet, n: number) {
  return Number.isInteger(n) && n >= 0 && n < sheet.headers.length;
}

// A duplicate remains ambiguous even when both candidate values look identical.
function lookup(left: Sheet, right: Sheet, { keys, fields }: Lookup) {
  if (!keys.length || keys.length > 2 || keys.some(([a,b]) => !validColumn(left,a) || !validColumn(right,b))
    || [0,1].some(side => new Set(keys.map(pair => pair[side])).size !== keys.length)) {
    throw Error('Choose one or two distinct key columns in each file.');
  }
  if (!fields.length || fields.some(n => !validColumn(right,n)) || new Set(fields).size !== fields.length) {
    throw Error('Select at least one column to bring across.');
  }
  const headers = [...left.headers];
  for (const n of fields) {
    const name = right.headers[n];
    let label = name;
    for (let i = 1; headers.includes(label); i++) label = 'Lookup ' + i + ' · ' + name;
    headers.push(label);
  }
  function key(row: string[], side: number) {
    const parts = keys.map(pair => row[pair[side]]);
    return parts.some(v => !v || v.trim() !== v) ? null : JSON.stringify(parts);
  }
  const index = new Map<string,number[]>();
  let skipped = 0;
  right.rows.forEach((row,i) => {
    const id = key(row,1);
    if (!id) { skipped++; return; }
    const hits = index.get(id);
    if (hits) hits.push(i);
    else index.set(id,[i]);
  });
  return {
    headers, skipped,
    convert(row: string[]) {
      const id = key(row,0);
      const hits = id ? index.get(id) : undefined;
      const match = hits?.length === 1 ? right.rows[hits[0]] : undefined;
      const issue = !id ? 'Blank or padded key' : !hits ? 'No match' : !match ? 'Multiple matches' : '';
      return {
        values: [...row,...fields.map(i => match?.[i] ?? '')], issue,
        detail: hits ? [String(hits.length),hits.slice(0,2).map(n=>n+1).join(' / ')] : ['0',''],
      };
    },
  };
}

function mapper(left: Sheet, template: Sheet, { fields }: Mapping) {
  if (fields.length !== template.headers.length || fields.some(f =>
    (!validColumn(left,f.source) && f.source !== -1 && f.source !== -2) || f.fixed.length > 250)) {
    throw Error('Choose a source column, a fixed value or an intentional blank for every destination.');
  }
  if (!fields.some(f=>f.source >= 0)) throw Error('Map at least one source column.');
  const headers = template.headers;
  return {
    headers, skipped: 0,
    convert(row: string[]) {
      const values = fields.map(f => f.source === -2 ? f.fixed : f.source === -1 ? '' : row[f.source]);
      const missing = headers.filter((_,i)=>fields[i].required && !values[i].trim());
      const issue = missing.length ? 'Required value missing' : values.every(v=>!v.trim()) ? 'Empty output row' : '';
      return { values, issue, detail:[missing.join(' | ')] };
    },
  };
}

export function transferCsv([left,right]: Sheet[], plan: Plan, progress = (_n: number) => {}) {
  if (!left?.rows.length || !right || (plan.mode === 'lookup' && !right.rows.length)) throw Error('Choose both CSVs.');
  const isLookup = plan.mode === 'lookup';
  const task = plan.mode === 'lookup' ? lookup(left,right,plan) : mapper(left,right,plan);
  if (task.headers.length > 100 || left.rows.length * task.headers.length > 1000000) {
    throw Error('Use at most 100 output columns and 1,000,000 output cells.');
  }
  let protectedCells = 0, bytes = 0, written = 0, issues = 0;
  const encoder = new TextEncoder();
  function output(header: string[], safe: boolean) {
    const preview: string[][] = [];
    const lines: string[] = [];
    function append(row: string[], show = true) {
      // Reject a huge repeated lookup value before allocating a joined string.
      if (row.reduce((n,v)=>n+v.length,bytes) > 80*1024*1024) throw Error('Output exceeds 80 MiB. Select fewer columns or rows.');
      const cells = row.map(v=>{
        if (safe && formulaLike(v)) { protectedCells++; return "'" + v; }
        return v;
      });
      if (!lines.length && new Set(cells).size !== cells.length) throw Error('Formula protection would duplicate headers. Rename a column.');
      const line = cells.map(quoteCsv).join(',') + '\r\n';
      bytes += encoder.encode(line).length;
      if (bytes > 80*1024*1024) throw Error('Output exceeds 80 MiB. Select fewer columns or rows.');
      lines.push(line);
      if (show && preview.length < 6) preview.push(cells.map(v=>v.length>100 ? v.slice(0,97)+'…' : v));
    }
    append(header);
    return { append, preview, finish:()=>new Blob([lines.join('')],{type:'text/csv;charset=utf-8'}) };
  }
  const main = output(task.headers,plan.safe);
  const audit = output(['Source record','Output record','Status',...(isLookup ? ['Lookup matches','First two lookup records'] : ['Missing fields'])],true);
  left.rows.forEach((row,i)=>{
    const { values, issue, detail } = task.convert(row);
    if (issue) issues++;
    const keep = isLookup || !issue;
    if (keep) { main.append(values); written++; }
    audit.append([String(i+1),keep ? String(written) : '',issue || (isLookup ? 'Matched' : 'Included'),...detail],!!issue);
    if (i%5000 === 4999) progress((i+1)/left.rows.length);
  });
  return { written, issues, skipped:task.skipped, protectedCells, file:main.finish(), report:audit.finish(),
    preview:main.preview, exceptions:audit.preview };
}
export type TransferResult = ReturnType<typeof transferCsv>;
