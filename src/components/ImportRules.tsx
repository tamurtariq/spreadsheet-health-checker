import { useEffect, useRef, useState } from 'react';
import type { Info } from '../lib/batchCsv';
import { headerChanges, saveRules, type RulePlan, type RuleResult, type Template, type Picklist } from '../lib/importRules';
import { examples, examplePack } from '../lib/transferExamples';
import { download, Preview } from './CsvPreview';
import '../styles/import-review.css';
import '../styles/batch.css';
import '../styles/transfer.css';

const initial:Template={mode:'template',required:[],unique:''};
const defaults:Picklist={mode:'picklist',field:'',target:'',alias:'',allowBlank:false};

export default function ImportRules({mode,createWorker}:{mode:RulePlan['mode']; createWorker?:()=>Worker}) {
  const template=mode==='template';
  const sample=examples[mode];
  const labels=template ? ['Source CSV','Template or rules'] : ['Source CSV','Options CSV'];
  const hints=template ? ['The export to validate.','CSV headers or a saved rules JSON file.']
    : ['The records to prepare.','Allowed values and optional aliases.'];
  const action=template ? 'Validate CSV' : 'Map values';
  const worker = useRef<Worker|null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [inputs,setInputs] = useState<(File|undefined)[]>([]);
  const [files,setFiles] = useState<Info[]>([]);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const [ready,setReady] = useState(false);
  const [demo,setDemo] = useState(false);
  const [rules,setRules]=useState(initial);
  const [options,setOptions]=useState(defaults);
  const [result,setResult] = useState<RuleResult>();
  const [revision,setRevision] = useState(0);

  function clear() {
    worker.current?.terminate();
    worker.current=null;
    setReady(false); setBusy(''); setError(''); setInputs([]); setDemo(false); setFiles([]);
    setRules(initial); setOptions(defaults); setResult(undefined); setRevision(n=>n+1);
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
        if (data.saved) setRules(data.saved);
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
    if (example) {
      setRules({...initial,required:['Owner'],unique:'ID'});
      setOptions({...defaults,field:'Stage',target:'Option',alias:'Alias'});
    }
    setBusy('Reading files…');
    worker.current?.postMessage({files:next,template,savedRules:template});
  }
  const {missing,extra}=files.length && template ? headerChanges(files[0].headers,files[1].headers) : {missing:[],extra:[]};
  function run() {
    setBusy('Validating rows…'); setResult(undefined); setError('');
    worker.current?.postMessage({rules:template ? rules : options});
  }
  function select(label:string, file:number, key:'field'|'target'|'alias') {
    return <label className="transfer-key">{label}
      <select value={options[key]} onChange={e=>setOptions({...options,[key]:e.target.value})}>
        <option value="">{key==='alias' ? 'No aliases' : 'Choose a column'}</option>
        {files[file].headers.map(h=><option key={h} value={h}>{h}</option>)}
      </select>
    </label>;
  }
  return <section className="import-review batch transfer" aria-label={action}>
    <div className="batch-top">
      <strong>{demo ? 'Example files' : template ? 'Check an export' : 'Prepare dropdown values'}</strong>
      <div className="transfer-buttons">
        {!inputs.length && <button disabled={!ready} onClick={()=>choose(sample.names.map((n,i)=>new File([sample.csv[i]],n)),true)}>Try an example</button>}
        {!busy && (!!inputs.length || !!error) && <button onClick={clear}>{demo ? 'Use my files' : inputs.length ? 'Clear files' : 'Retry'}</button>}
      </div>
    </div>
    {!files.length && !demo && <>
      <div key={revision} className="batch-grid">
        {labels.map((label,i)=><label key={label} className="batch-choose">{label}
          <input type="file" accept={template && i===1 ? '.csv,.json' : '.csv'} disabled={!ready || !!busy} onChange={e=>{
            const next=inputs.slice(); next[i]=e.target.files?.[0]; choose(next);
          }}/><small>{hints[i]}</small>
        </label>)}
      </div>
      <p>{createWorker ? <button className="pack-link" onClick={()=>download(examplePack(mode),mode+'.zip')}>Download example files</button>
        : <a href={'/examples/'+mode+'.zip'} download>Download example files</a>} · Includes the expected passing rows</p>
    </>}
    {!!files.length && <fieldset disabled={!!busy || !ready} onChange={()=>{setResult(undefined);setError('');}}>
      <legend>{template ? 'Check the headers and choose your rules' : 'Choose a column and its allowed values'}</legend>
      <div className="batch-grid">
        {files.map((f,i)=><div key={i} className="batch-file">
          <strong>{labels[i]}</strong>
          <p>{f.name} · {template && i===1 ? f.headers.length+' columns' : f.count.toLocaleString('en-US')+' rows'}</p>
          {!template && (i===0 ? select('Field to check',0,'field') : <>
            {select('Allowed value',1,'target')}{select('Alias (optional)',1,'alias')}
          </>)}
        </div>)}
      </div>
      {template ? <>
        {missing.length+extra.length>0 ? <div role="alert">
          <strong>All rows will be held until the headers match.</strong>
          {!!missing.length && <p>Missing · {missing.join(', ')}</p>}
          {!!extra.length && <p>Unexpected · {extra.join(', ')}</p>}
        </div> : <p>All headers match. Passing rows will follow the template order.</p>}
        <h3>Required fields</h3>
        <div className="transfer-fields">{files[1].headers.map(h=><label className="batch-option" key={h}>
          <input type="checkbox" checked={rules.required.includes(h)} onChange={e=>setRules({...rules,required:e.target.checked ? [...rules.required,h] : rules.required.filter(x=>x!==h)})}/>{h}
        </label>)}</div>
        <label className="transfer-key">Unique ID (optional)
          <select value={rules.unique} onChange={e=>setRules({...rules,unique:e.target.value})}>
            <option value="">Skip ID check</option>
            {files[1].headers.map(h=><option key={h} value={h}>{h}</option>)}
          </select>
        </label>
        <p>Saved rules include the template headers and your selections. Use the JSON file in place of a template on your next run.</p>
      </> : <>
        {options.target && options.target===options.alias && <p role="alert">Choose a different alias column.</p>}
        <label className="batch-option"><input type="checkbox" checked={options.allowBlank}
          onChange={e=>setOptions({...options,allowBlank:e.target.checked})}/>Allow empty cells</label>
      </>}
      {demo && <p className="transfer-hint">{sample.instructions}</p>}
      <div className="transfer-buttons">
        <button className="primary" disabled={!template && (!options.field || !options.target || options.alias===options.target)} onClick={run}>{action}</button>
        {template && <button onClick={()=>download(saveRules(files[1].headers,rules),'template-rules.json')}>Save rules</button>}
      </div>
    </fieldset>}
    {busy && <div className="batch-top"><span role="status">{busy}</span><button onClick={clear}>Cancel and clear</button></div>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="batch-result">
      <h2 role="status" ref={heading} tabIndex={-1}>{result.written} passed · {result.review} held</h2>
      {!template && <p>Values replaced · {result.changed}</p>}
      {result.written>0 && <><h3>Passing rows</h3><Preview rows={result.preview} label="Passing records"/></>}
      {result.review>0 && <>
        <h3>Exceptions</h3><Preview rows={result.exceptions} label="Exceptions"/>
        {template && <p>Column numbers start at 1 in the source file.</p>}
      </>}
      <p>Previews show up to five records. Formula-like cells prefixed across downloads · {result.protectedCells}</p>
      <div className="transfer-buttons">
        {result.written>0 && <button className="primary" onClick={()=>download(result.file,'passed.csv')}>Download passing rows</button>}
        {result.review>0 && <>
          <button onClick={()=>download(result.held,'held.csv')}>Download held rows</button>
          <button onClick={()=>download(result.report,'exceptions.csv')}>Download exceptions</button>
        </>}
        <button onClick={()=>download(result.summary,'summary.txt')}>Download summary</button>
      </div>
      <p>The summary contains counts and the run time. The other downloads may contain private data.</p>
    </div>}
    <noscript>Enable JavaScript to run local CSV checks.</noscript>
  </section>;
}
