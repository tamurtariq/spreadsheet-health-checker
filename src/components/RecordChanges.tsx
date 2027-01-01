import { useEffect, useRef, useState } from 'react';
import type { Info } from '../lib/batchCsv';
import { sharedHeaders, type ChangePlan, type ChangeResult } from '../lib/recordChanges';
import { examples, examplePack } from '../lib/transferExamples';
import { download, Preview } from './CsvPreview';
import '../styles/import-review.css';
import '../styles/batch.css';
import '../styles/transfer.css';

export default function RecordChanges({mode,createWorker}:{mode:ChangePlan['mode']; createWorker?:()=>Worker}) {
  const undo = mode==='rollback';
  const sample = examples[mode];
  const labels = undo ? ['Before CSV','After CSV','Current CSV'] : ['Updates CSV','Master CSV'];
  const hints = undo ? ['Original values before the import.','Export taken just after the import.','Latest export, including later edits.']
    : ['Proposed values and the matching ID.','The list to update, in its original order.'];
  const action = undo ? 'Plan rollback' : 'Preview updates';
  const worker = useRef<Worker|null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [inputs,setInputs] = useState<(File|undefined)[]>([]);
  const [files,setFiles] = useState<Info[]>([]);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const [ready,setReady] = useState(false);
  const [demo,setDemo] = useState(false);
  const [key,setKey] = useState('');
  const [fields,setFields] = useState<string[]>([]);
  const [result,setResult] = useState<ChangeResult>();
  const [revision,setRevision] = useState(0);

  function clear() {
    worker.current?.terminate();
    worker.current=null;
    setReady(false); setBusy(''); setError(''); setInputs([]); setDemo(false); setFiles([]);
    setKey(''); setFields([]); setResult(undefined); setRevision(n=>n+1);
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
        const common=sharedHeaders(data.files);
        setFiles(data.files);
        setKey(common.find(h=>/^(id|record id|contact id|sku)$/i.test(h)) ?? '');
      }
      if (data.result) setResult(data.result);
    };
    return ()=>{thread.terminate(); worker.current=null;};
  },[revision]);
  useEffect(()=>{ if (result) heading.current?.focus(); },[result]);

  function choose(next:(File|undefined)[],example=false) {
    setError(''); setInputs(next); setDemo(example);
    if (!labels.every((_,i)=>next[i])) return;
    if (example) setFields(['Owner','Region']);
    setBusy('Reading files…');
    worker.current?.postMessage({files:next});
  }
  const common=sharedHeaders(files);
  const shared=common.filter(h=>h!==key);
  function run() {
    setBusy('Comparing records…'); setResult(undefined); setError('');
    worker.current?.postMessage({changes:{mode,key,fields}});
  }
  return <section className="import-review batch transfer" aria-label={action}>
    <div className="batch-top">
      <strong>{demo ? 'Example files' : undo ? 'Compare three snapshots' : 'Match two exports'}</strong>
      <div className="transfer-buttons">
        {!inputs.length && <button disabled={!ready} onClick={()=>choose(sample.names.map((n,i)=>new File([sample.csv[i]],n)),true)}>Try an example</button>}
        {!busy && (!!inputs.length || !!error) && <button onClick={clear}>{demo ? 'Use my files' : inputs.length ? 'Clear files' : 'Retry'}</button>}
      </div>
    </div>
    {!files.length && !demo && <>
      <div key={revision} className={undo ? 'batch-grid snapshots' : 'batch-grid'}>
        {labels.map((label,i)=><label key={label} className="batch-choose">{label}
          <input type="file" accept=".csv" disabled={!ready || !!busy} onChange={e=>{
            const next=inputs.slice(); next[i]=e.target.files?.[0]; choose(next);
          }}/><small>{hints[i]}</small>
        </label>)}
      </div>
      <p>{createWorker ? <button className="pack-link" onClick={()=>download(examplePack(mode),mode+'.zip')}>Download example files</button>
        : <a href={'/examples/'+mode+'.zip'} download>Download example files</a>} · Includes the expected full CSV</p>
    </>}
    {!!files.length && <fieldset disabled={!!busy || !ready} onChange={()=>{setResult(undefined);setError('');}}>
      <legend>Confirm the files and choose the columns to change.</legend>
      <div className={undo?'batch-grid snapshots':'batch-grid'}>{files.map((f,i)=><div key={i} className="batch-file"><strong>{labels[i]}</strong><p>{f.name} · {f.count.toLocaleString('en-US')} rows</p></div>)}</div>
      {common.length<2 ? <p role="alert">Share at least two identical column headings across all files. Clear the files and align the headers first.</p> : <>
        <label className="transfer-key">Unique key<select value={key} onChange={e=>{setKey(e.target.value);setFields([]);}}>
          <option value="">Choose a column</option>{common.map(h=><option key={h} value={h}>{h}</option>)}
        </select></label>
        {key && <>
          <h3>{undo ? 'Fields to restore' : 'Fields to update'}</h3>
          <div className="transfer-fields">{shared.map(h=><label className="batch-option" key={h}>
            <input type="checkbox" checked={fields.includes(h)} onChange={e=>setFields(e.target.checked?[...fields,h]:fields.filter(x=>x!==h))}/>{h}
          </label>)}</div>
          <p>Only shared headers appear here. Unselected columns keep their current values.</p>
        </>}
        <p className="transfer-hint">{demo ? sample.instructions : undo ? 'A later edit to an imported value holds the whole record for review. Empty restore targets also need review.' : 'Blank updates are skipped. New IDs appear in the report only.'}</p>
        <button className="primary" disabled={!fields.length || !key} onClick={run}>{action}</button>
      </>}
    </fieldset>}
    {busy && <div className="batch-top"><span role="status">{busy}</span><button onClick={clear}>Cancel and clear</button></div>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="batch-result">
      <h2 role="status" ref={heading} tabIndex={-1}>{result.written} {result.written===1 ? 'row' : 'rows'} with changes · {result.review} to review</h2>
      <p>Cells to change · {result.cells} {!undo && ' / Blank updates skipped · '+result.skipped} / Formula-like cells prefixed across downloads · {result.protectedCells}</p>
      {result.written>0 && <>
        <h3>Proposed values for changed rows</h3>
        <Preview rows={result.preview} label="Proposed changes"/>
        <p>The changes file includes the ID and every selected field on these rows, even unchanged values. Check for new edits before using it.</p>
      </>}
      {result.review>0 && <><h3>Records left for review</h3><Preview rows={result.exceptions} label="Review records"/></>}
      <p>Previews show up to five records with long values shortened. The report counts columns from 1 in the {undo?'current':'master'} file.</p>
      <div className="transfer-buttons">
        {result.written>0 && <>
          <button className="primary" onClick={()=>download(result.file,undo?'proposed-rollback.csv':'updated.csv')}>Download full CSV</button>
          <button onClick={()=>download(result.changes,'changed-rows.csv')}>Download changed rows</button>
        </>}
        <button onClick={()=>download(result.report,'decisions.csv')}>Download row report</button>
      </div>
    </div>}
    <noscript>Enable JavaScript to run local CSV checks.</noscript>
  </section>;
}
