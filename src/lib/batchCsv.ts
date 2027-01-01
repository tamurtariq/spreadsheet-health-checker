import Papa from 'papaparse';
import { zipSync } from 'fflate';

export type Mode = 'combine' | 'split';
export type Sheet = { name: string; headers: string[]; rows: string[][] };
export type Info = Omit<Sheet,'rows'> & { count: number };
export type Options = {
  safe: boolean;
  split?: { rows: number; bytes: number; keys: string[] };
  combine?: { headers: string[][]; strict: boolean; trace: boolean };
};
export type Output = {
  file: Blob; name: string; records: number; protectedCells: number;
  parts: { name: string; start: number; end: number; bytes: number }[];
  preview: string[][];
};
export const maxInput = 50 * 1024 * 1024;
const maxOutput = 80 * 1024 * 1024;
const encoder = new TextEncoder();

function validHeaders(headers: string[]) {
  if (!headers.length || headers.length > 100 || headers.some(h => !h.trim() || h.length > 120 || /[\r\n]/.test(h))
    || new Set(headers).size !== headers.length) {
    throw Error('Use up to 100 unique, nonblank, single-line headers of 120 characters or fewer.');
  }
}

export function parseBatch(name: string, csv: string, budget = { cells: 0, rows: 0 }, headerOnlyAllowed = false): Sheet {
  let headers: string[] | undefined;
  const rows: string[][] = [];
  if (csv.includes('\0')) throw Error('Use a UTF-8 CSV with no null characters.');
  Papa.parse<string[]>(csv, {
    delimiter: ',', skipEmptyLines: true,
    step({ data, errors }) {
      if (errors.length) throw Error('Check the CSV quotes near data record ' + (rows.length+1) + '.');
      if (!headers) {
        headers = data;
        validHeaders(headers);
        return;
      }
      if (data.length !== headers.length) throw Error('Record ' + (rows.length+1) + ' has a different width from the header.');
      if (data.every((v,i) => v === headers![i])) throw Error('Repeated header at data record ' + (rows.length+1) + '. Remove it or confirm the source file.');
      budget.cells += data.length;
      if (++budget.rows > 200000 || budget.cells > 1000000) throw Error('Exceeds 200,000 data records or 1,000,000 cells across files.');
      rows.push(data);
    },
  });
  if (!headers || (!rows.length && !headerOnlyAllowed)) throw Error('Include a header and at least one data record.');
  return { name, headers, rows };
}

export function resolveColumns(mapped: string[][], strict: boolean, trace: boolean) {
  mapped.forEach(validHeaders);
  const union = [...new Set(mapped.flat())];
  if (strict && mapped.some(h => h.length !== union.length)) {
    throw Error('The mapped headers differ. Align them or turn off “Require identical columns”.');
  }
  if (trace) union.push('Source file','Source record');
  validHeaders(union);
  return union;
}

// A key spanning records 1 and 4 also binds the records between them.
// Extending each block to the last occurrence keeps interleaved groups in order.
function blockEnds(sheet: Sheet, keys: string[]) {
  const indexes = keys.map(k => sheet.headers.indexOf(k));
  if (keys.length > 2 || new Set(keys).size !== keys.length || indexes.includes(-1)) {
    throw Error('Choose distinct group columns from the input file.');
  }
  const ends = new Uint32Array(sheet.rows.length);
  if (!keys.length) return ends;
  const last = new Map<string,number>();
  for (let i = sheet.rows.length-1; i >= 0; i--) {
    const values = indexes.map(j => sheet.rows[i][j]);
    if (values.some(v => !v || v.trim() !== v || v.length > 512)) {
      throw Error('Record ' + (i+1) + ' needs nonblank group values up to 512 characters without outer spaces.');
    }
    const key = JSON.stringify(values);
    if (!last.has(key)) last.set(key,i);
    ends[i] = last.get(key)!;
  }
  return ends;
}

export function formulaLike(v: string) {
  return (/^\s*[=+@-]|^[\r\n\t]/.test(v) && !/^-\d+(?:\.\d+)?$/.test(v));
}

export function quoteCsv(v: string) {
  return /[",\r\n]|^ | $/.test(v) ? '"' + v.replaceAll('"','""') + '"' : v;
}

export function batchOutput(files: Sheet[], options: Options, progress = (_n: number) => {}): Output {
  const { split, combine } = options;
  if (!!split === !!combine || (split && files.length !== 1) || (combine && (files.length < 2 || files.length > 20))) {
    throw Error('Choose one CSV to split or 2–20 CSVs to combine.');
  }
  const records = files.reduce((n,f) => n+f.rows.length,0);
  let protectedCells = 0;
  const preview: string[][] = [];
  const protect = (v: string) => options.safe && formulaLike(v);
  function line(values: string[]) {
    const show = preview.length < 5;
    const sample: string[] = [];
    const encoded = values.map(v => {
      if (protect(v)) { v = "'" + v; protectedCells++; }
      if (show) sample.push(v.length > 120 ? v.slice(0,117)+'…' : v);
      return quoteCsv(v);
    }).join(',') + '\r\n';
    if (show) preview.push(sample);
    return encoder.encode(encoded);
  }
  const parts: Output['parts'] = [];
  const headers = combine ? resolveColumns(combine.headers,combine.strict,combine.trace) : files[0].headers;
  if (new Set(headers.map(v=>protect(v) ? "'"+v : v)).size !== headers.length) {
    throw Error('Two headers would become identical after formula protection. Rename them before exporting.');
  }
  if (headers.length * records > 1000000) throw Error('Output would exceed 1,000,000 cells. Use fewer files or columns.');
  const header = line(headers);
  if (combine) {
    if (combine.headers.length !== files.length) throw Error('Review the file mappings.');
    const lines = [header];
    let count = 0, size = header.length;
    files.forEach((file,i) => {
      const mapped = combine.headers[i];
      if (mapped.length !== file.headers.length) throw Error('Map every input column.');
      const indexes = headers.slice(0,combine.trace ? -2 : undefined).map(h=>mapped.indexOf(h));
      file.rows.forEach((row,j) => {
        const fields = indexes.map(idx=>idx < 0 ? '' : row[idx]);
        if (combine.trace) fields.push(file.name,String(j+1));
        const bytes = line(fields);
        size += bytes.length;
        if (size > maxOutput) throw Error('Combined output exceeds 80 MiB. Use fewer files.');
        lines.push(bytes);
        if (++count % 5000 === 0) progress(count/records);
      });
    });
    const file = new Blob(lines,{type:'text/csv;charset=utf-8'});
    return { name:'combined.csv', file, records, protectedCells, preview, parts };
  }

  if (!split || !Number.isInteger(split.rows) || split.rows < 1 || split.rows > 200000 ||
    !Number.isSafeInteger(split.bytes) || split.bytes < 1 || split.bytes > maxOutput) {
    throw Error('Enter whole limits from 1 to 200,000 rows and 1 to 83,886,080 bytes.');
  }
  const sheet = files[0], ends = blockEnds(sheet,split.keys);
  const entries: Record<string,Uint8Array> = {};
  let start = 0, total = 0, size = header.length;
  let lines = [header];
  function flush(end: number) {
    if (parts.length >= 500 || (total += size) > maxOutput) throw Error('Exceeds 500 files or 80 MiB of output. Increase the part limits or reduce the input.');
    const name = 'part-' + String(parts.length+1).padStart(3,'0') + '.csv';
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const line of lines) { bytes.set(line,offset); offset += line.length; }
    entries[name] = bytes;
    parts.push({ name, start:start+1, end, bytes:size });
    start = end;
    lines = [header];
    size = header.length;
  }
  for (let i = 0; i < records;) {
    const first = i, block = [];
    let last = i, length = 0;
    while (i <= last) {
      last = Math.max(last,ends[i]);
      const encoded = line(sheet.rows[i++]);
      block.push(encoded);
      length += encoded.length;
      if (i % 5000 === 0) progress(i/records);
    }
    if (block.length > split.rows || header.length+length > split.bytes) {
      throw Error('Records ' + (first+1) + '–' + i + ' must stay together. Allow at least ' + block.length + ' rows and ' + (header.length+length) + ' bytes per part or review grouping.');
    }
    if (i-start > split.rows || size+length > split.bytes) flush(first);
    for (const bytes of block) lines.push(bytes);
    size += length;
  }
  flush(records);
  entries['manifest.txt'] = encoder.encode(['Part\tFirst record\tLast record\tRows\tBytes',
    ...parts.map(p=>[p.name,p.start,p.end,p.end-p.start+1,p.bytes].join('\t'))].join('\r\n'));
  const archive = zipSync(entries,{level:1});
  return { name:'csv-parts.zip',file:new Blob([archive.slice().buffer as ArrayBuffer],{type:'application/zip'}),records,protectedCells,preview,parts };
}
