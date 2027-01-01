import { useEffect, useRef, useState } from 'react';
import type { Info } from '../lib/batchCsv';
import type { ListPlan, ListResult } from '../lib/cleanLists';
import { examples, examplePack } from '../lib/transferExamples';
import { download, Preview } from './CsvPreview';
import '../styles/import-review.css';
import '../styles/batch.css';
import '../styles/transfer.css';

export default function ListCleaner({mode, createWorker}:{mode:ListPlan['mode']; createWorker?:()=>Worker}) {
  const merge = mode === 'merge';
  const sample = examples[mode];
  const worker = useRef<Worker | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [demo,setDemo] = useState(false);
  const [inputs,setInputs] = useState<(File|undefined)[]>([]);
  const [files,setFiles] = useState<Info[]>([]);
  const [plan,setPlan] = useState<ListPlan>({mode,key:-1,second:-1,fold:!merge});
  const [result,setResult] = useState<ListResult>();
  const [revision,setRevision] = useState(0);

  function clear() {
    setRevision(n=>n+1);
    setBusy(''); setDemo(false); setInputs([]); setFiles([]); setError(''); setResult(undefined);
    worker.current?.postMessage({ clear:true });
  }
  function start() {
    worker.current?.terminate();
    setReady(false);
    try {
      const thread = createWorker ? createWorker() : new Worker(new URL('../lib/batch.worker.ts',import.meta.url),{type:'module'});
      worker.current = thread;
      thread.onerror = ()=>{
        if (worker.current !== thread) return;
        thread.terminate(); worker.current = null; clear(); setReady(false);
        setError('Could not load the file processor. Reload this page to try again.');
      };
      thread.onmessage = ({data})=>{
        if (worker.current !== thread) return;
        if (data.ready) { setReady(true); return; }
        if (data.status) { setBusy(data.status); return; }
        setBusy('');
        if (data.error) { setError(data.error); return; }
        if (data.files) {
          const info: Info[] = data.files;
          setFiles(info);
          const suggest = (f:Info)=>f.headers.findIndex(h=> (merge ? /^(id|record id|contact id|email)$/i : /^(email|email address|e-mail)$/i).test(h));
          setPlan({mode,key:suggest(info[0]),second:merge ? -1 : suggest(info[1]),fold:!merge});
        }
        if (data.result) setResult(data.result);
      };
    } catch { setError('Could not start a worker in this browser.'); }
  }
  useEffect(()=>{ start(); return ()=>worker.current?.terminate(); },[]);
  useEffect(()=>{ if (result) title.current?.focus(); },[result]);
  function choose(next:(File|undefined)[],example=false) {
    setInputs(next); setDemo(example); setError('');
    if (!next[0] || (!merge && !next[1])) return;
    setBusy('Reading CSV…');
    worker.current?.postMessage({files:next});
  }
  function update(change:Partial<ListPlan>) {
    setPlan({...plan,...change}); setResult(undefined); setError('');
  }
  const labels = merge ? ['Source CSV'] : ['Source CSV','Exclusion CSV'];
  const action = merge ? 'Merge rows' : 'Subtract lists';
  return <section className="import-review batch transfer" aria-label={action}>
    <div className="batch-top">
      <strong>{demo ? 'Example files' : merge ? 'Combine records by key' : 'Compare two lists'}</strong>
      <div className="transfer-buttons">
        {!files.length && !demo && <button disabled={!ready || !!busy} onClick={()=>choose(sample.csv.map((v,i)=>new File([v],sample.names[i])),true)}>Try an example</button>}
        {!!inputs.length && <button disabled={!!busy} onClick={clear}>{demo ? 'Use my files' : 'Clear files'}</button>}
      </div>
    </div>
    {!files.length && !demo && <>
      <div className={merge ? 'single-list' : 'batch-grid'} key={revision}>
        {labels.map((label,i)=><label className="batch-choose" key={label}>{label}
          <input type="file" accept=".csv" disabled={!ready || !!busy} onChange={e=>{
            const next=inputs.slice(); next[i]=e.target.files?.[0]; choose(next);
          }}/>
          <small>{merge ? 'Include a unique identifier for each person or item.' : i ? 'The opt-outs or IDs to remove.' : 'The full list you want to filter.'}</small>
        </label>)}
      </div>
      <p>{createWorker
        ? <button className="pack-link" onClick={()=>download(examplePack(mode),mode+'.zip')}>Download the example and expected result</button>
        : <a href={'/examples/'+mode+'.zip'} download>Download the example and expected result</a>}</p>
    </>}
    {!!files.length && <fieldset disabled={!!busy}>
      <legend>Check the matching columns before continuing.</legend>
      {files.map((f,i)=><div className="batch-file" key={i}><strong>{labels[i]} · {f.name}</strong> · {f.count.toLocaleString('en-US')} records</div>)}
      <div className="batch-grid">
        {['Match by',merge ? 'Second key (optional)' : 'Exclude by'].map((name,i)=><label key={name}>{name}
          <select value={i ? plan.second : plan.key} onChange={e=>update(i ? {second:Number(e.target.value)} : {key:Number(e.target.value)})}>
            <option value={-1}>{i && merge ? 'None' : 'Choose a column'}</option>
            {files[merge ? 0 : i].headers.map((h,j)=><option key={j} value={j}>{h}</option>)}
          </select>
        </label>)}
      </div>
      <label className="batch-option"><input type="checkbox" checked={plan.fold} onChange={e=>update({fold:e.target.checked})}/>Ignore case and outer spaces in keys</label>
      <p className="transfer-hint">{demo ? sample.instructions : merge ? 'Different nonblank values put the entire group in review. The first spelling of each key is kept.' : 'All copies of a match are set aside. Missing source keys go to review. Check that your exclusion list is complete.'}</p>
      <button className="primary" onClick={()=>{setError(''); setResult(undefined); setBusy('Checking records…'); worker.current?.postMessage({list:plan});}}>{action}</button>
    </fieldset>}
    {busy && <div className="batch-top"><span role="status">{busy}</span><button onClick={()=>{clear(); start();}}>Cancel and clear</button></div>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="batch-result">
      <h2 ref={title} tabIndex={-1} role="status">Output · {result.written} {result.written===1?'row':'rows'}</h2>
      <p>{merge ? 'Additional rows merged' : 'Matching rows excluded'} · {merge ? result.combined : result.excluded} &nbsp; / &nbsp; To review · {result.review}</p>
      <div className="transfer-buttons">
        {!!result.written && <button className="primary" onClick={()=>download(result.file,merge?'merged.csv':'remaining.csv')}>Download {merge?'merged':'remaining'} CSV</button>}
        {!!(result.excluded+result.review) && <button onClick={()=>download(result.held,'set-aside.csv')}>Download set-aside rows</button>}
        <button onClick={()=>download(result.report,'decisions.csv')}>Download row report</button>
      </div>
      <p>{result.protectedCells} cells prefixed across downloads. Previews show up to five records. Long values are shortened here.</p>
      {!!result.written && <><h3>Output preview</h3><Preview rows={result.preview} label="Output preview"/></>}
      {!!(result.excluded+result.review) && <>
        <h3>Why rows were set aside</h3>
        <Preview rows={result.exceptions} label="Decisions"/>
        <h3>Set-aside rows</h3>
        <Preview rows={result.heldPreview} label="Set-aside rows"/>
      </>}
    </div>}
    <noscript>Enable JavaScript to process CSV files locally.</noscript>
  </section>;
}
