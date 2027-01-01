import { useEffect, useRef, useState } from 'react';
import type { Info, Mode, Options, Output } from '../lib/batchCsv';
import '../styles/import-review.css';
import '../styles/batch.css';

const samples = {
  split: [
    ['orders.csv','Order,Item,Units\n001,Red,2\n001,Blue,3\n002,Green,4\n002,Gold,1\n003,Red,2'],
  ],
  combine: [
    ['north.csv','Order,Item,Units\n001,Red,2\n001,Blue,3'],
    ['south.csv','Quantity,Order,Item\n4,002,Green\n1,002,Gold\n2,003,Red'],
  ],
};

function save(file: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}

export default function BatchCsv({ mode }: { mode: Mode }) {
  const splitting = mode === 'split';
  const worker = useRef<Worker | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [demo,setDemo] = useState(false);
  const [files,setFiles] = useState<Info[]>([]);
  const [mapping,setMapping] = useState<string[][]>([]);
  const [keys,setKeys] = useState(['','']);
  const [rows,setRows] = useState('10000');
  const [bytes,setBytes] = useState('15000000');
  const [trace,setTrace] = useState(false);
  const [strict,setStrict] = useState(false);
  const [safe,setSafe] = useState(true);
  const [result,setResult] = useState<Output>();
  const first = files[0]?.headers ?? [];
  const total = files.reduce((n,f)=>n+f.count,0);
  const outputColumns = [...new Set(mapping.flat())];
  const renamed = files.reduce((n,f,i)=>n+f.headers.filter((h,j)=>mapping[i][j] !== h).length,0);

  function reset() {
    if (input.current) input.current.value = '';
    setFiles([]); setMapping([]); setKeys(['','']);
    setRows('10000'); setBytes('15000000');
    setSafe(true); setTrace(false); setStrict(false); setDemo(false);
    setBusy(''); setError(''); setResult(undefined);
  }

  function startWorker() {
    worker.current?.terminate();
    setReady(false);
    try {
      const thread = new Worker(new URL('../lib/batch.worker.ts',import.meta.url),{type:'module'});
      worker.current = thread;
      thread.onerror = () => {
        if (worker.current !== thread) return;
        thread.terminate();
        reset(); setReady(false);
        setError('The local processor stopped. Reload the page or try smaller files.');
      };
      thread.onmessage = ({data}) => {
        if (worker.current !== thread) return;
        if (data.ready) { setReady(true); return; }
        if (data.status) { setBusy(data.status); return; }
        setBusy('');
        if (data.error) { setError(data.error); return; }
        if (data.files) {
          const info: Info[] = data.files;
          setFiles(info);
          setMapping(info.map(f=>f.headers));
          const handle = info[0].headers.find(h=>/^(handle|url handle)$/i.test(h));
          setKeys([handle ?? '', '']);
        }
        if (data.result) setResult(data.result);
      };
    } catch {
      setError('This browser could not start the local file processor.');
    }
  }
  useEffect(()=>{
    startWorker();
    return ()=>worker.current?.terminate();
  },[]);
  useEffect(()=>{ if (result) heading.current?.focus(); },[result]);

  function choose(list: File[], example = false) {
    if (!list.length) return;
    reset();
    if (splitting ? list.length !== 1 : list.length < 2 || list.length > 20) {
      setError(splitting ? 'Choose one CSV file.' : 'Select 2 to 20 CSV files together.');
      return;
    }
    setDemo(example);
    if (example) {
      setRows('3'); setTrace(true);
    }
    setBusy('Opening files…');
    worker.current?.postMessage({ files:list });
  }
  function run() {
    setResult(undefined); setError('');
    const options: Options = splitting
      ? { safe, split:{ rows:Number(rows),bytes:Number(bytes),keys:keys.filter(Boolean) } }
      : { safe, combine:{ headers:mapping,strict,trace } };
    setBusy(splitting ? 'Packing rows…' : 'Combining rows…');
    worker.current?.postMessage({options});
  }

  return <section className="import-review batch" aria-label={splitting ? 'Split a CSV file' : 'Combine CSV files'}>
    <div className="batch-top">
      <strong>{demo ? 'Example files' : splitting ? 'One product or order export' : 'Two or more CSV exports'}</strong>
      {files.length || demo ? <button disabled={!!busy} onClick={()=>{reset(); worker.current?.postMessage({clear:true});}}>
        {demo ? 'Use my files' : 'Clear files'}
      </button> : <button disabled={!ready || !!busy} onClick={()=>choose(samples[mode].map(([name,data])=>new File([data],name)),true)}>Try an example</button>}
    </div>
    {!files.length && !demo && <label className="batch-choose">{splitting ? 'Choose a CSV' : 'Select 2–20 CSVs together'}
      <input ref={input} type="file" multiple={!splitting} accept=".csv,text/csv" disabled={!ready || !!busy}
        onChange={e=>choose(Array.from(e.target.files ?? []))}/>
      <small>UTF-8 · comma separated · up to 50 MiB in total</small>
    </label>}
    {files.length > 0 && <fieldset disabled={!!busy} onChange={()=>{setResult(undefined); setError('');}}>
      <legend>{total.toLocaleString('en-US')} records in {files.length} {files.length === 1 ? 'file' : 'files'}</legend>
      {files.map((file,i)=>{
        const extra = file.headers.filter(h=>!first.includes(h));
        const missing = outputColumns.filter(h=>!mapping[i].includes(h));
        return <div key={i} className="batch-file">
          <div className="batch-top">
            <strong>{file.name}</strong>
            {demo && <button onClick={()=>save(new Blob([samples[mode][i][1]],{type:'text/csv'}),file.name)}>Download sample</button>}
          </div>
          <small>{file.count} records · {file.headers.length} columns</small>
          {!splitting && missing.length > 0 && <p>Blank in this file · {missing.join(', ')}</p>}
          {!splitting && extra.length > 0 && <div className="batch-grid">{extra.map(h=>{
            const col = file.headers.indexOf(h);
            return <label key={h}>Map “{h}” to
              <select value={mapping[i][col]} onChange={e=>setMapping(mapping.map((list,j)=>i===j ? list.map((v,k)=>k===col ? e.target.value : v) : list))}>
                <option value={h}>Keep as “{h}”</option>
                {first.map(name=><option key={name}>{name}</option>)}
              </select>
            </label>;
          })}</div>}
        </div>;
      })}
      {splitting ? <>
        <div className="batch-grid">
          <label>Max data rows per file<input type="number" min="1" max="200000" value={rows} onChange={e=>setRows(e.target.value)} /></label>
          <label>Max bytes per file<input type="number" min="1" max="83886080" value={bytes} onChange={e=>setBytes(e.target.value)} /></label>
          <label>Keep together by<select value={keys[0]} onChange={e=>setKeys([e.target.value,''])}>
            <option value="">No grouping</option>{first.map(h=><option key={h}>{h}</option>)}
          </select></label>
          {keys[0] && <label>Second group column<select value={keys[1]} onChange={e=>setKeys([keys[0],e.target.value])}>
            <option value="">None</option>{first.filter(h=>h!==keys[0]).map(h=><option key={h}>{h}</option>)}
          </select></label>}
        </div>
        <p>Both limits apply. The header counts toward the byte limit. {demo && 'Choose Order to see how grouping changes the split.'}</p>
      </> : <>
        <p>{outputColumns.length} mapped columns before source labels. {renamed > 0 && renamed + ' renamed. '}Match names exactly or map different labels to the first file.</p>
        <label className="batch-option"><input type="checkbox" checked={strict} onChange={e=>setStrict(e.target.checked)}/>Require identical columns after mapping</label>
        <label className="batch-option"><input type="checkbox" checked={trace} onChange={e=>setTrace(e.target.checked)}/>Include source file and record number</label>
      </>}
      <label className="batch-option"><input type="checkbox" checked={safe} onChange={e=>setSafe(e.target.checked)}/>Prefix formula-like text with an apostrophe</label>
      {!safe && <p role="alert">Only use original values with trusted files. Spreadsheet software may run formulas when you open the output.</p>}
      <button className="primary" onClick={run}>{splitting ? 'Prepare split' : 'Combine files'}</button>
    </fieldset>}
    {busy && <div className="batch-top"><span role="status">{busy}</span><button onClick={()=>{reset(); startWorker();}}>Cancel and clear</button></div>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="batch-result">
      <h2 ref={heading} tabIndex={-1} role="status">{result.records.toLocaleString('en-US')} records · {splitting ? result.parts.length + ' CSV ' + (result.parts.length===1 ? 'file' : 'files') : '1 combined CSV'}</h2>
      <p>{result.protectedCells} source cells prefixed for formula protection. {splitting && 'The ZIP includes a manifest with row ranges and sizes.'}</p>
      <button className="primary" onClick={()=>save(result.file,result.name)}>{splitting ? 'Download ZIP' : 'Download combined CSV'}</button>
      {splitting && <div className="scroll-table" tabIndex={0} role="region" aria-label="Part sizes"><table>
        <thead><tr><th>File</th><th>Records</th><th>Rows</th><th>Bytes</th></tr></thead>
        <tbody>{result.parts.map(p=><tr key={p.name}><td>{p.name}</td><td>{p.start}–{p.end}</td><td>{p.end-p.start+1}</td><td>{p.bytes}</td></tr>)}</tbody>
      </table></div>}
      <p>First {result.preview.length-1} output records · long values shortened here</p>
      <div className="scroll-table" role="region" aria-label="Output preview" tabIndex={0}>
        <table><thead><tr>{result.preview[0].map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
          <tbody>{result.preview.slice(1).map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>}
    <noscript>Enable JavaScript to process files in this tab.</noscript>
  </section>;
}
