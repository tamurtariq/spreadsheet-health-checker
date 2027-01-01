import { useRef, useState } from 'react';
import { commonFields, contactCheck, fixtures, input, properties, stockCheck, type Field, type Input, type Workflow } from '../lib/operations';
import type { Report } from '../lib/sellerChecks';
import { download, Results } from './SellerCheck';
import '../styles/operations.css';

const names = {
  contacts: ['HubSpot export', 'Planned import'],
  stock: ['Shopify snapshot', 'Physical count', 'Latest export'],
};
const hints = {
  contacts: ['Current contacts with Record ID or email', 'New values and the same identifier'],
  stock: ['On hand when counting started', 'One total per SKU and location', 'Optional · check for later changes'],
};

function Column({label, columns, value, change, optional = false}: {
  label: string; columns: string[]; value: string; change: (s: string) => void; optional?: boolean;
}) {
  return <label>{label}
    <select value={value} onChange={e => change(e.target.value)}>
      <option value="">{optional ? 'Ignore' : 'Select column'}</option>
      {columns.map(c => <option key={c}>{c}</option>)}
    </select>
  </label>;
}

export default function OperationsCheck({kind}: {kind: Workflow}) {
  const crm = kind === 'contacts';
  const [files,setFiles] = useState<(Input | undefined)[]>([]);
  const [fields,setFields] = useState<Field[]>([]);
  const [demo,setDemo] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [report,setReport] = useState<Report>();
  const [first,second] = files;
  const labels = names[kind];
  const ready = first && second;
  const hasFiles = files.some(Boolean);
  const controls = useRef<(HTMLInputElement | null)[]>([]);

  function invalidate() {
    setReport(undefined);
    setError('');
  }
  function revise(next: typeof files) {
    invalidate();
    setFiles(next);
    if (crm) setFields(next[0] && next[1] ? commonFields(next[0],next[1]).slice(0,12) : []);
  }
  function replace(i: number, next?: Input) {
    const copy = files.slice();
    copy[i] = next;
    revise(copy);
  }
  function clear() {
    controls.current.forEach(el => { if (el) el.value = ''; });
    revise([]);
    setDemo(false);
  }
  function example() {
    const data = fixtures[kind].map((text,i) => input(text,kind,i));
    revise(data);
    setDemo(true);
    setReport(crm ? contactCheck(data[0],data[1],commonFields(data[0],data[1])) : stockCheck(data[0],data[1],data[2]));
  }
  async function choose(i: number, control: HTMLInputElement) {
    const file = control.files?.[0];
    if (!file) { replace(i); return; }
    setBusy(true);
    invalidate();
    try {
      if (!/\.csv$/i.test(file.name) || file.size > 5*1024*1024) throw Error('Choose a CSV up to 5 MiB.');
      const csv = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      replace(i,input(csv,kind,i));
    } catch(e) {
      control.value = '';
      replace(i);
      setError(labels[i] + ' — ' + (e instanceof Error ? e.message : 'Check the encoding.'));
    } finally {
      setBusy(false);
    }
  }
  function run() {
    if (!first || !second) return;
    invalidate();
    try {
      setReport(crm ? contactCheck(first,second,fields) : stockCheck(first,second,files[2]));
    } catch(e) {
      setError(e instanceof Error ? e.message : 'Check the files and columns.');
    }
  }
  function updateFields(next: Field[]) {
    invalidate();
    setFields(next);
  }

  return <section className="import-review seller-check operations" aria-label={crm ? 'Review a contact import' : 'Reconcile a stocktake'}>
    <div className="seller-toolbar">
      <strong>{demo ? 'Example files' : 'Choose your CSV files'}</strong>
      {hasFiles ? <button disabled={busy} onClick={clear}>{demo ? 'Use my files' : 'Clear files'}</button>
        : <button disabled={busy} onClick={example}>Try an example</button>}
    </div>
    <div className={'seller-grid ' + kind}>{labels.map((label,i) => {
      const file = files[i];
      return <div className="source-box" key={label}>
        <h2><span>{i+1}</span>{label}</h2>
        <p className="seller-hint">{hints[kind][i]}</p>
        {demo ? <button onClick={() => download(label, fixtures[kind][i])}>Download sample</button>
          : <input ref={el => { controls.current[i] = el; }} type="file" accept=".csv,text/csv" disabled={busy} aria-label={label} onChange={e => choose(i,e.target)} />}
        {file && <fieldset disabled={busy}>
          <legend>{label} · {file.table.rows.length} records</legend>
          <div className="map-grid">
            <Column label={crm ? 'Record ID' : 'SKU'} columns={file.table.columns} value={file.first} optional={crm}
              change={first => replace(i,{...file,first})} />
            <Column label={crm ? 'Email' : 'Location'} columns={file.table.columns} value={file.second} optional={crm}
              change={second => replace(i,{...file,second})} />
            {!crm && <Column label={i===1 ? 'Counted units' : 'On hand'} columns={file.table.columns} value={file.quantity}
              change={quantity => replace(i,{...file,quantity})} />}
          </div>
          {!demo && i===2 && <button onClick={() => {
            replace(i);
            if (controls.current[i]) controls.current[i].value = '';
          }}>Remove refresh</button>}
        </fieldset>}
      </div>;
    })}</div>
    {crm && first && second && <fieldset className="property-map" disabled={busy}>
      <legend>Properties to compare · {fields.length} of 12 selected</legend>
      <p className="seller-hint">Only these pairs are checked. Changing an identifier or file resets this list to the first 12 matching headers.</p>
      {fields.map((field,i) => <div key={i} className="pair">
        {(['current','incoming'] as const).map(side => <Column key={side} label={side === 'current' ? 'Export property' : 'Import property'}
          columns={properties(side === 'current' ? first : second)} value={field[side]}
          change={name => updateFields(fields.map((f,j) => i===j ? {...f,[side]:name} : f))} />)}
        <button aria-label={'Remove property ' + (i+1)} onClick={() => updateFields(fields.filter((_,j) => j!==i))}>Remove</button>
      </div>)}
      {fields.length < 12 && <button onClick={() => updateFields([...fields,{current:'',incoming:''}])}>Add property</button>}
    </fieldset>}
    <div className="review-actions">
      <button className="primary" disabled={!ready || busy} onClick={run}>{busy ? 'Reading…' : crm ? 'Preview import' : 'Compare counts'}</button>
      <span className="seller-hint">{crm ? 'Blank incoming cells are skipped.' : 'Missing counts stay open for review.'}</span>
    </div>
    {error && <p role="alert">{error}</p>}
    {report && <Results key={kind} report={report} filename={(demo ? 'example-' : '') + (crm ? 'contact-import' : 'stocktake')} demo={demo} />}
    <noscript>Enable JavaScript to process your files in this tab.</noscript>
  </section>;
}
