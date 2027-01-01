import { useState } from 'react';
import { labels, readTable, reportCsv, review, sample } from '../lib/importReview';
import '../styles/import-review.css';

const files = ['Before', 'After', 'Approved changes'];
type Table = ReturnType<typeof readTable>;

export default function ImportReview() {
  const [tables, setTables] = useState<(Table | undefined)[]>([]);
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [result, setResult] = useState<ReturnType<typeof review>>();
  const [demo, setDemo] = useState(false);

  function reset(example: boolean) {
    setGeneration(n => n + 1);
    setTables([]);
    setKey('');
    setDemo(example);
    setError('');
    setResult(example ? review(readTable(sample[0]), readTable(sample[1]), 'ID', readTable(sample[2])) : undefined);
  }

  async function choose(i: number, input: HTMLInputElement) {
    setBusy(true);
    setDemo(false);
    setResult(undefined);
    setError('');
    const next = tables.slice();
    next[i] = undefined;
    if (!i) setKey('');
    try {
      const file = input.files?.[0];
      if (file) {
        if (!/\.csv$/i.test(file.name) || file.size > 5 * 1024 * 1024) throw Error('Choose a CSV up to 5 MiB.');
        next[i] = readTable(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
      }
    } catch (e) {
      input.value = '';
      setError(files[i] + ' — ' + (e instanceof Error ? e.message : 'Check the file encoding.'));
    } finally {
      setTables(next);
      setBusy(false);
    }
  }

  function run() {
    const [before, after, plan] = tables;
    if (!before || !after) return;
    try {
      setError('');
      setResult(review(before, after, key, plan));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check the files.');
    }
  }

  function download() {
    if (!result) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([reportCsv(result)], { type: 'text/csv;charset=utf-8' }));
    link.download = demo ? 'example-review.csv' : 'import-review.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  const matches = result?.filter(row => row[0] === 'Expected') ?? [];
  const issues = result?.filter(row => row[0] !== 'Expected') ?? [];
  const preview = issues.slice(0, 50).concat(matches.slice(0, Math.max(0, 50 - issues.length)));
  return <section className="import-review" aria-label="Compare CSV files">
    <div key={generation} className="file-grid">
      {files.map((name, i) => <label key={name}>
        {name}{i === 2 && <small> · optional</small>}
        <input type="file" disabled={busy} accept=".csv" onChange={e => choose(i, e.currentTarget)} />
      </label>)}
    </div>
    <div className="review-actions">
      <label>Match rows by
        <select disabled={!tables[0] || busy} value={key} onChange={e => {
          setResult(undefined); setError(''); setKey(e.target.value);
        }}>
          <option value="">{tables[0] ? 'Choose a unique column' : 'Select Before first'}</option>
          {tables[0]?.columns.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <button className="primary" disabled={busy || !key || !tables[1]} onClick={run}>Compare files</button>
      {demo || tables.some(Boolean)
        ? <button disabled={busy} onClick={() => reset(false)}>Clear files</button>
        : <button disabled={busy} onClick={() => reset(true)}>Try an example</button>}
    </div>
    {demo && <p>Download the example files · {files.map((name,i) =>
      <a key={name} download={name + '.csv'} href={'data:text/csv;charset=utf-8,' + encodeURIComponent(sample[i])}> {name} </a>
    )}</p>}
    {error && <p role="alert">{error}</p>}
    <div role="status">
      {result && <p><b>{demo ? 'Example · ' : ''}{issues.length} {issues.length === 1 ? 'item' : 'items'} to review</b>
        {demo || tables[2] ? ` · ${matches.length} ${matches.length === 1 ? 'target' : 'targets'} matched` : ' · Comparing two exports'}
        {result.length > 50 && ' · Showing 50 entries, exceptions first'}
      </p>}
    </div>
    {result && result.length > 0 && <>
      <div className="scroll-table" role="region" aria-label="Comparison results" tabIndex={0}>
        <table>
          <thead><tr>{labels.map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{preview.map((entry, i) => <tr key={i}>
            {entry.map((value, j) => <td key={j} data-label={labels[j]}>{j === 0
              ? <span data-ok={value === 'Expected'}>{value}</span>
              : value}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <button onClick={download}>Download full CSV report</button>
      <small> Added and removed rows are listed by ID. Formula-like text is prefixed with an apostrophe in the report.</small>
    </>}
  </section>;
}
