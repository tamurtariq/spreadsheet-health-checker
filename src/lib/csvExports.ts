import { formulaLike, quoteCsv } from './batchCsv';

// Share the byte budget and protection count across every download in a run.
export function csvExports() {
  let protectedCells = 0, bytes = 0;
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
  return { output, get protectedCells() { return protectedCells; } };
}
