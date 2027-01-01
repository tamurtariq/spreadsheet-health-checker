import { useEffect, useRef, useState } from 'react';
import type { Info } from '../lib/batchCsv';
import type { Field, Plan, TransferResult } from '../lib/transferCsv';
import { examples, examplePack } from '../lib/transferExamples';
import '../styles/import-review.css';
import '../styles/batch.css';
import '../styles/transfer.css';

function download(file: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}

function Preview({rows,label}: {rows:string[][]; label:string}) {
  return <div className="scroll-table" role="region" tabIndex={0} aria-label={label}>
    <table><thead><tr>{rows[0].map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
      <tbody>{rows.slice(1).map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

type KeyPair = [number,number];
export default function TransferCsv({mode}: {mode: Plan['mode']}) {
  const lookup = mode === 'lookup';
  const sample = examples[mode];
  const worker = useRef<Worker | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [demo,setDemo] = useState(false);
  const [inputs,setInputs] = useState<(File|undefined)[]>([]);
  const [files,setFiles] = useState<Info[]>([]);
  const [keys,setKeys] = useState<KeyPair[]>([]);
  const [fields,setFields] = useState<number[]>([]);
  const [mapping,setMapping] = useState<Field[]>([]);
  const [safe,setSafe] = useState(true);
  const [result,setResult] = useState<TransferResult>();
  const [revision,setRevision] = useState(0);

  function clear() {
    setRevision(n=>n+1);
    setBusy(''); setDemo(false); setInputs([]); setFiles([]); setError(''); setResult(undefined);
    setKeys([]); setFields([]); setMapping([]); setSafe(true);
    worker.current?.postMessage({clear:true});
  }
  function start() {
    worker.current?.terminate();
    setReady(false);
    try {
      const thread = new Worker(new URL('../lib/batch.worker.ts',import.meta.url),{type:'module'});
      worker.current = thread;
      thread.onerror = () => {
        if (worker.current !== thread) return;
        thread.terminate(); worker.current = null;
        clear(); setReady(false); setError('The file processor stopped. Reload the page or try smaller files.');
      };
      thread.onmessage = ({data})=>{
        if (worker.current !== thread) return;
        if (data.ready) { setReady(true); return; }
        if (data.status) { setBusy(data.status); return; }
        setBusy('');
        if (data.error) { setError(data.error); return; }
        if (data.files) {
          const info: Info[] = data.files;
          const [a,b] = info.map(f=>f.headers);
          const common = a.findIndex(h=>b.includes(h));
          setFiles(info);
          setKeys([[common,common < 0 ? -1 : b.indexOf(a[common])]]);
          setFields([]);
          setMapping(b.map(h=>({source:a.includes(h) ? a.indexOf(h) : -3, fixed:'',required:false})));
        }
        if (data.result) setResult(data.result);
      };
    } catch { setError('Could not start the file processor in this browser.'); }
  }
  useEffect(()=>{ start(); return ()=>worker.current?.terminate(); },[]);
  useEffect(()=>{
    if (!demo || !files.length) return;
    if (lookup) setFields([2]);
    else setMapping([{source:1,fixed:'',required:true},{source:0,fixed:'',required:false},{source:-2,fixed:'Lead',required:false}]);
  },[files,demo,lookup]);
  useEffect(()=>{ if (result) heading.current?.focus(); },[result]);

  function choose(list: (File|undefined)[], example=false) {
    setInputs(list); setError(''); setDemo(example);
    if (!list[0] || !list[1]) return;
    setBusy('Reading files…');
    worker.current?.postMessage({files:list,template:!lookup});
  }
  function run() {
    const plan: Plan = lookup ? {mode:'lookup',keys,fields,safe} : {mode:'mapper',fields:mapping,safe};
    setResult(undefined); setBusy('Preparing export…'); setError('');
    worker.current?.postMessage({plan});
  }
  function update(i:number, change:Partial<Field>) {
    setMapping(mapping.map((m,j)=>j===i ? {...m,...change} : m));
  }
  const source = files[0]?.headers ?? [], target = files[1]?.headers ?? [];
  const unused = source.filter((_,i)=>!mapping.some(f=>f.source===i));
  const resetLabel = demo ? 'Use my files' : 'Clear files';

  return <section className="import-review batch transfer" aria-label={lookup ? 'CSV lookup' : 'CSV column mapping'}>
    <div className="batch-top">
      <strong>{demo ? 'Example files' : lookup ? 'Match records across two files' : 'Match an export to a template'}</strong>
      <div className="transfer-buttons">
        {!files.length && !demo && <button disabled={!ready || !!busy} onClick={()=>choose(sample.csv.map((v,i)=>new File([v],sample.names[i])),true)}>Try an example</button>}
        {(demo || !!inputs.length) && <button disabled={!!busy} onClick={clear}>{resetLabel}</button>}
      </div>
    </div>
    {!files.length && !demo && <div className="batch-grid" key={revision}>
      {['Source CSV',lookup ? 'Lookup CSV' : 'Template CSV'].map((name,i)=>
        <label key={i} className="batch-choose">{name}
          <input type="file" accept=".csv" disabled={!ready || !!busy} onChange={e=>{
            const next = inputs.slice(); next[i] = e.target.files?.[0]; choose(next);
          }}/>
          <small>{!i ? 'The rows you want to keep, in their original order.' : lookup ? 'The values to bring in, such as prices by SKU.' : 'Only the header sets the output order. Sample rows are ignored.'}</small>
        </label>)}
    </div>}
    {!files.length && !demo && <p>Want to check the result yourself? <button className="pack-link" onClick={()=>download(examplePack(mode),mode+'-example.zip')}>Download example and expected CSV</button></p>}
    {!!files.length && <fieldset disabled={!!busy} onChange={()=>{setError(''); setResult(undefined);}}>
      <legend>{lookup ? 'Select the matching columns and values to add.' : 'Choose what goes into each template column.'}</legend>
      <div className="batch-grid">{files.map((f,i)=><div className="batch-file" key={i}>
        <strong>{f.name}</strong>
        <p>{i && !lookup ? f.count + ' sample rows ignored' : f.count + ' records'} · {f.headers.length} columns</p>
      </div>)}</div>
      {demo && <p className="transfer-hint">{sample.instructions}</p>}
      {lookup ? <>
        {keys.map((pair,i)=><div className="batch-grid" key={i}>
          {['Source','Lookup'].map((name,j)=><label key={j}>{name} key {i+1}
            <select value={pair[j]} onChange={e=>{
              const next: KeyPair = [...pair]; next[j] = Number(e.target.value);
              setKeys(keys.map((p,k)=>k===i ? next : p));
            }}>
              <option value={-1}>Choose a column</option>
              {files[j].headers.map((h,k)=><option value={k} key={k}>{h}</option>)}
            </select>
          </label>)}
        </div>)}
        <button className="transfer-key" onClick={()=>{
          setResult(undefined); setError('');
          setKeys(keys.length===1 ? [...keys,[-1,-1]] : [keys[0]]);
        }}>
          {keys.length===1 ? 'Add a second key' : 'Remove second key'}
        </button>
        <h3>Columns to add</h3>
        <div className="transfer-fields">{target.map((h,i)=><label key={i} className="batch-option">
          <input type="checkbox" checked={fields.includes(i)} onChange={e=>setFields(e.target.checked ? [...fields,i].sort((a,b)=>a-b) : fields.filter(n=>n!==i))}/>{h}
        </label>)}</div>
        <p>Exact matches only. Blank or padded keys and multiple matches leave new cells empty. Original columns stay intact.</p>
      </> : <>
        {mapping.map(({source:from,fixed,required},i)=><div className="transfer-row" key={i}>
          <strong>{target[i]}</strong>
          <label><select aria-label={'Value for '+target[i]} value={from} onChange={e=>update(i,{source:Number(e.target.value)})}>
            <option value={-3}>Choose a value</option>
            <option value={-1}>Leave blank</option>
            <option value={-2}>Fixed value</option>
            {source.map((h,j)=><option value={j} key={j}>Column · {h}</option>)}
          </select></label>
          {from===-2 && <input type="text" maxLength={250} placeholder="Fixed value" aria-label={'Fixed value for '+target[i]} value={fixed} onChange={e=>update(i,{fixed:e.target.value})}/>}
          <label className="batch-option"><input type="checkbox" aria-label={'Require '+target[i]} checked={required} onChange={e=>update(i,{required:e.target.checked})}/>Required</label>
        </div>)}
        <p>{unused.length ? 'Source columns left out · '+unused.join(', ') : 'All source columns are mapped.'} Rows missing required values go to review.</p>
      </>}
      <label className="batch-option"><input type="checkbox" checked={safe} onChange={e=>setSafe(e.target.checked)}/>Prefix formula-like text with an apostrophe</label>
      {!safe && <p role="alert">Use original values only with trusted files. Spreadsheet software may run formulas.</p>}
      <button className="primary" onClick={run}>{lookup ? 'Match rows' : 'Prepare import'}</button>
    </fieldset>}
    {busy && <div className="batch-top"><span role="status">{busy}</span><button onClick={()=>{clear();start();}}>Cancel and clear</button></div>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="batch-result">
      <h2 tabIndex={-1} ref={heading} role="status">{result.written.toLocaleString('en-US')} {lookup ? 'rows retained' : 'rows included'} · {result.issues.toLocaleString('en-US')} to review</h2>
      <p>{lookup ? 'Rows under review remain in the CSV with blank lookup values.' : 'Rows under review are excluded from the import.'} {result.skipped>0 && result.skipped+' lookup rows skipped for blank or padded keys. '}{result.protectedCells} cells prefixed across downloads.</p>
      <div className="transfer-buttons">
        {result.written>0 && <button className="primary" onClick={()=>download(result.file,lookup?'matched.csv':'import.csv')}>{lookup ? 'Download matched CSV' : 'Download import CSV'}</button>}
        <button onClick={()=>download(result.report,'row-review.csv')}>Download row report</button>
      </div>
      {result.issues>0 && <><h3>First {result.exceptions.length-1} to review</h3><Preview rows={result.exceptions} label="Review preview"/></>}
      {result.written>0 && <><h3>Output preview</h3><Preview rows={result.preview} label="Output preview"/></>}
      <p>Previews show up to five records and shorten long values. The row report covers every source record.</p>
    </div>}
    <noscript>Enable JavaScript to process your files in this tab.</noscript>
  </section>;
}
