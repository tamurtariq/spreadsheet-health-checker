import { useEffect, useRef, useState } from 'react';
import type { Info } from '../lib/batchCsv';
import type { ReferencePlan, ReferenceResult } from '../lib/references';
import { examples, examplePack } from '../lib/transferExamples';
import { download, Preview } from './CsvPreview';
import '../styles/import-review.css';
import '../styles/batch.css';
import '../styles/transfer.css';

export default function ReferenceCheck({mode,createWorker}:{mode:ReferencePlan['mode']; createWorker?:()=>Worker}) {
  const remap = mode==='remap';
  const sample = examples[mode];
  const labels = remap ? ['Source CSV','ID map CSV','Destination CSV'] : ['Child CSV','Parent CSV'];
  const hints = remap ? ['Rows with old references.','One old and new ID per row.','Current export of parent records.']
    : ['For example, deals with company IDs.','For example, the list of companies.'];
  const action = remap ? 'Verify replacements' : 'Check references';
  const worker = useRef<Worker|null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [inputs,setInputs] = useState<(File|undefined)[]>([]);
  const [files,setFiles] = useState<Info[]>([]);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const [ready,setReady] = useState(false);
  const [demo,setDemo] = useState(false);
  const [keys,setKeys] = useState<string[]>([]);
  const [result,setResult] = useState<ReferenceResult>();
  const [revision,setRevision] = useState(0);

  function clear() {
    worker.current?.terminate();
    worker.current=null;
    setReady(false); setBusy(''); setError(''); setInputs([]); setDemo(false); setFiles([]);
    setKeys([]); setResult(undefined); setRevision(n=>n+1);
  }
  useEffect(()=>{
    let thread:Worker;
    try {
      thread=createWorker ? createWorker() : new Worker(new URL('../lib/batch.worker.ts',import.meta.url),{type:'module'});
    } catch { setError('This browser could not start the CSV processor.'); return; }
    worker.current=thread;
    thread.onerror=()=>{
      if (thread!==worker.current) return;
      thread.terminate(); setReady(false); setBusy(''); setResult(undefined);
      setError('CSV processor unavailable. Retry with a smaller file or use the offline edition.');
    };
    thread.onmessage=({data})=>{
      if (thread!==worker.current) return;
      if (data.ready) {setReady(true); return;}
      if (data.status) {setBusy(data.status); return;}
      setBusy('');
      if (data.error) {setError(data.error); return;}
      if (data.files) {
        setFiles(data.files);
      }
      if (data.result) setResult(data.result);
    };
    return ()=>{thread.terminate(); worker.current=null;};
  },[revision]);
  useEffect(()=>{ if (result) heading.current?.focus(); },[result]);

  function choose(next:(File|undefined)[],example=false) {
    setError(''); setInputs(next); setDemo(example);
    if (!labels.every((_,i)=>next[i])) return;
    if (example) setKeys(remap ? ['Company ID','Old ID','New ID','ID'] : ['Company ID','ID']);
    setBusy('Reading files…');
    worker.current?.postMessage({files:next});
  }
  const selectors = remap ? ['Source reference','Old ID in map','New ID in map','Destination ID'] : ['Child reference','Parent ID'];
  const sameColumn = remap && keys[1] && keys[1]===keys[2];
  function run() {
    setBusy('Checking references…'); setResult(undefined); setError('');
    worker.current?.postMessage({references:{mode,child:keys[0],oldId:keys[1],newId:keys[2],parent:keys[selectors.length-1]}});
  }
  return <section className="import-review batch transfer" aria-label={action}>
    <div className="batch-top">
      <strong>{demo ? 'Example files' : remap ? 'Verify an ID map' : 'Match child and parent rows'}</strong>
      <div className="transfer-buttons">
        {!inputs.length && <button disabled={!ready} onClick={()=>choose(sample.names.map((n,i)=>new File([sample.csv[i]],n)),true)}>Try an example</button>}
        {!busy && (!!inputs.length || !!error) && <button onClick={clear}>{demo ? 'Use my files' : inputs.length ? 'Clear files' : 'Retry'}</button>}
      </div>
    </div>
    {!files.length && !demo && <>
      <div key={revision} className={remap ? 'batch-grid snapshots' : 'batch-grid'}>
        {labels.map((label,i)=><label key={label} className="batch-choose">{label}
          <input type="file" accept=".csv" disabled={!ready || !!busy} onChange={e=>{
            const next=inputs.slice(); next[i]=e.target.files?.[0]; choose(next);
          }}/><small>{hints[i]}</small>
        </label>)}
      </div>
      <p>{createWorker ? <button className="pack-link" onClick={()=>download(examplePack(mode),mode+'.zip')}>Download example files</button>
        : <a href={'/examples/'+mode+'.zip'} download>Download example files</a>} · Includes the expected verified rows</p>
    </>}
    {!!files.length && <fieldset disabled={!!busy || !ready} onChange={()=>{setResult(undefined);setError('');}}>
      <legend>Choose the ID columns in each file</legend>
      <div className={remap?'batch-grid snapshots':'batch-grid'}>
        {files.map((f,i)=><div key={i} className="batch-file">
          <strong>{labels[i]}</strong><p>{f.name} · {f.count.toLocaleString('en-US')} rows</p>
          {selectors.map((label,j)=>{
            const fileIndex=remap ? [0,1,1,2][j] : j;
            return i===fileIndex && <label key={label} className="transfer-key">{label}
              <select value={keys[j] ?? ''} onChange={e=>{
                const next=keys.slice(); next[j]=e.target.value; setKeys(next);
              }}>
                <option value="">Choose a column</option>
                {f.headers.map(h=><option key={h} value={h}>{h}</option>)}
              </select>
            </label>;
          })}
        </div>)}
      </div>
      {sameColumn && <p role="alert">Choose different old and new ID columns.</p>}
      <p className="transfer-hint">{demo ? sample.instructions : remap ? 'Each old and new ID must appear only once in the map. The destination ID must be unique.' : 'References can repeat in the child file. Each must match one parent exactly.'}</p>
      <button className="primary" disabled={!!sameColumn || selectors.some((_,i)=>!keys[i])} onClick={run}>{action}</button>
    </fieldset>}
    {busy && <div className="batch-top"><span role="status">{busy}</span><button onClick={clear}>Cancel and clear</button></div>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="batch-result">
      <h2 role="status" ref={heading} tabIndex={-1}>{result.written} verified · {result.review} to review</h2>
      <p>Parent rows with invalid or duplicate IDs · {result.invalid} / Unused valid parents · {result.unused}</p>
      {result.written>0 && <>
        <h3>{remap ? 'Verified rows with destination IDs' : 'Rows linked to one parent'}</h3>
        <Preview rows={result.preview} label="Verified records"/>
      </>}
      {result.review>0 && <><h3>Why rows were held</h3><Preview rows={result.exceptions} label="Review decisions"/></>}
      <p>Previews show up to five rows with long values shortened. Formula-like cells prefixed across downloads · {result.protectedCells}</p>
      <div className="transfer-buttons">
        {result.written>0 && <button className="primary" onClick={()=>download(result.file,remap?'remapped.csv':'verified.csv')}>Download verified rows</button>}
        {result.review>0 && <button onClick={()=>download(result.held,'review.csv')}>Download held rows</button>}
        <button onClick={()=>download(result.report,'decisions.csv')}>Download row report</button>
        <button onClick={()=>download(result.inventory,'parents.csv')}>Download parent report</button>
      </div>
    </div>}
    <noscript>Enable JavaScript to run local CSV checks.</noscript>
  </section>;
}
