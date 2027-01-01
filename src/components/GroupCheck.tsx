import { useState } from 'react';
import { checkGroups, exampleFiles, exampleSources, source, type Mode, type Source } from '../lib/groupChecks';
import { Column, download, Results } from './CsvReview';
import '../styles/operations.css';
import '../styles/group-check.css';

const labels = ['Left file', 'Right file'];

export default function GroupCheck({ mode }: { mode: Mode }) {
  const totals = mode === 'totals';
  const [files,setFiles] = useState<(Source | undefined)[]>([]);
  const [demo,setDemo] = useState(false);
  const [generation,setGeneration] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [result,setResult] = useState<ReturnType<typeof checkGroups>>();
  const [left,right] = files;

  function change(next: typeof files) {
    setError('');
    setResult(undefined);
    setFiles(next);
  }
  function replace(i: number, file?: Source) {
    const next = files.slice();
    next[i] = file;
    change(next);
  }
  async function choose(i: number, control: HTMLInputElement) {
    const file = control.files?.[0];
    replace(i);
    if (!file) return;
    setBusy(true);
    try {
      if (!/\.csv$/i.test(file.name) || file.size > 5*1024*1024) throw Error('Choose a CSV up to 5 MiB.');
      const csv = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      replace(i,source(csv));
    } catch (e) {
      control.value = '';
      setError(labels[i] + ' — ' + (e instanceof Error ? e.message : 'Check the CSV format.'));
    } finally {
      setBusy(false);
    }
  }
  function run(a: Source, b: Source) {
    setError('');
    try {
      setResult(checkGroups(mode,a,b));
    } catch (e) {
      setResult(undefined);
      setError(e instanceof Error ? e.message : 'Review the files and column choices.');
    }
  }
  function example() {
    const data = exampleSources();
    change(data);
    setDemo(true);
    run(data[0],data[1]);
  }

  return <section className="import-review seller-check operations group-check" aria-label={totals ? 'Compare grouped totals' : 'Check a left join'}>
    <div className="seller-toolbar">
      <strong>{demo ? 'Example · orders and shipments' : 'Choose two CSV files'}</strong>
      {files.some(Boolean)
        ? <button disabled={busy} onClick={() => { change([]); setDemo(false); setGeneration(n => n + 1); }}>{demo ? 'Use my files' : 'Clear files'}</button>
        : <button disabled={busy} onClick={example}>Try an example</button>}
    </div>
    <div className="seller-grid">{labels.map((label,i) => {
      const file = files[i];
      const field = (prop: 'key' | 'detail' | 'amount', name: string) => file &&
        <Column label={name} columns={file.table.columns} value={file[prop]} optional={prop === 'detail'}
          change={value => replace(i,{...file,[prop]:value})} />;
      return <div className="source-box" key={label}>
        <h2><span>{i+1}</span>{label}</h2>
        <p className="seller-hint">{totals
          ? i ? 'Actual values, such as shipments' : 'Expected values, such as order lines'
          : i ? 'Look up matches in these rows' : 'Keep every row from this file'}</p>
        {demo ? <button onClick={() => download(i ? 'shipments' : 'orders', exampleFiles[i])}>Download sample</button>
          : <input key={generation} type="file" accept=".csv,text/csv" disabled={busy} aria-label={label} onChange={e => choose(i,e.target)} />}
        {file && <fieldset disabled={busy}>
          <legend>{label} · {file.table.rows.length} records</legend>
          <div className="map-grid">
            {field('key','First key')}
            {field('detail','Second key (optional)')}
            {totals && field('amount','Value to sum')}
          </div>
        </fieldset>}
      </div>;
    })}</div>
    <div className="review-actions">
      <button className="primary" disabled={busy || !left || !right} onClick={() => left && right && run(left,right)}>
        {busy ? 'Reading…' : totals ? 'Compare totals' : 'Check join'}
      </button>
      <span className="seller-hint">{totals ? 'Use the same unit on both sides.' : 'The preview counts rows without creating the merged file.'}</span>
    </div>
    {error && <p role="alert">{error}</p>}
    {result && <Results report={result.report} filename={(demo ? 'example-' : '') + mode} demo={demo}>
      <dl>{result.summary.map(([name,value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {result.baseline && <p>With the first key alone, the left join would produce <b>{result.baseline.output} {result.baseline.output === 1 ? 'row' : 'rows'}</b> and
        leave <b>{result.baseline.unmatched}</b> left {result.baseline.unmatched === 1 ? 'row' : 'rows'} unmatched.</p>}
      <p className="seller-hint">{totals
        ? 'Net change is right minus left. A missing group has no net change value.'
        : 'Each result represents a distinct key. Multiple left records can safely share one right record.'}
        {' '}Record numbers start at 1 after the header.</p>
    </Results>}
    <noscript>Enable JavaScript to process your files in this tab.</noscript>
  </section>;
}
