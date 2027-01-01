import { useState } from 'react';
import { currencies, examples, payouts, prices, source, type Kind, type Report, type Source } from '../lib/sellerChecks';
import { download, Results } from './CsvReview';

export default function SellerCheck({kind}: {kind: Kind}) {
  const etsy = kind === 'etsy';
  const labels = etsy ? ['Etsy deposits', 'Bank credits'] : ['Supplier targets', 'Shopify products'];
  const limits = etsy ? [2,2] : [1,3];
  const [files, setFiles] = useState<Source[][]>([[],[]]);
  const [unit, setUnit] = useState('');
  const [days, setDays] = useState('5');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demo, setDemo] = useState(false);
  const [result, setResult] = useState<Report>();
  const any = files.some(group => group.length);
  function invalidate() {
    setError('');
    setResult(undefined);
  }
  function update(side: number, next: Source[]) {
    invalidate();
    setFiles(files.map((group,i) => side === i ? next : group));
  }
  async function choose(side: number, input: HTMLInputElement) {
    const incoming = Array.from(input.files ?? []);
    input.value = '';
    if (!incoming.length) return;
    setBusy(true);
    invalidate();
    try {
      const next = files[side].slice();
      if (next.length + incoming.length > limits[side]) throw Error('Too many files. Remove an existing file first.');
      for (const f of incoming) {
        if (!/\.csv$/i.test(f.name) || f.size > 5 * 1024 * 1024) throw Error('Choose a CSV up to 5 MiB.');
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
        next.push(source(text, f.name, kind, !!side));
      }
      update(side,next);
    } catch (e) {
      setError(labels[side] + ' — ' + (e instanceof Error ? e.message : 'Could not read this CSV.'));
    } finally {
      setBusy(false);
    }
  }
  function run([left, right]: Source[][], currency: string, delay: string) {
    invalidate();
    try {
      setResult(etsy ? payouts(left, right, currency, Number(delay)) : prices(left[0], right, currency));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check the column mapping.');
    }
  }
  function reset(example: boolean) {
    invalidate();
    setDemo(example);
    setUnit(example ? 'USD' : '');
    setDays('5');
    const data = example ? examples[kind].map((csv, i) => [source(csv, labels[i] + '.csv', kind, !!i)]) : [[],[]];
    setFiles(data);
    if (example) run(data, 'USD', '5');
  }
  return <section className="import-review seller-check" aria-label={etsy ? 'Payout reconciliation' : 'Price verification'}>
    <div className="seller-toolbar">
      <strong>{demo ? 'Example files' : 'Choose your CSV files'}</strong>
      {!any ? <button onClick={() => reset(true)} disabled={busy}>Try an example</button>
        : <button onClick={() => reset(false)} disabled={busy}>{demo ? 'Use my files' : 'Clear files'}</button>}
    </div>
    <div className="seller-grid">{files.map((group, side) => <div key={side} className="source-box">
      <h2><span>{side+1}</span>{labels[side]}</h2>
      <p className="seller-hint">{(etsy ? ['One or two months of paid deposits', 'Incoming Etsy credits only, up to two files']
        : ['One target selling price per SKU', 'Up to three stores, one export per store'])[side]}</p>
      {!demo && group.length < limits[side] && <input aria-label={labels[side]} type="file" accept=".csv,text/csv" multiple={limits[side]>1}
        disabled={busy} onChange={e => choose(side,e.target)} />}
      {group.map((file,index) => {
        const label = etsy ? (side ? 'B' : 'E') + (index+1) : side ? 'Store ' + (index+1) : 'List';
        const patch = (values: Partial<Source>) => update(side,group.map((f,i) => i===index ? {...f,...values} : f));
        return <fieldset key={index} disabled={busy}>
          <legend>{label} · {file.name} · {file.table.rows.length} rows</legend>
          <div className="map-grid">
            {(['key','amount'] as const).map((field,j) => <label key={field}>{(etsy ? ['Date','Amount'] : ['SKU',side ? 'Store price' : 'Target price'])[j]}
              <select value={file[field]} onChange={e => patch({[field]:e.target.value})}>
                <option value="">Select column</option>
                {file.table.columns.map(c => <option key={c}>{c}</option>)}
              </select>
            </label>)}
            {etsy && <label>Date format<select value={file.dateFormat} onChange={e => patch({dateFormat:e.target.value as Source['dateFormat']})}>
              <option value="ISO">YYYY-MM-DD</option><option value="MDY">MM/DD/YYYY</option><option value="DMY">DD/MM/YYYY</option>
            </select></label>}
            {['currency','currency code'].includes(file.currency.toLowerCase()) ? <p>Checks “{file.currency}”</p> : <label>Currency column<select value={file.currency} onChange={e => patch({currency:e.target.value})}>
              <option value="">Use file currency below</option>{file.table.columns.map(c => <option key={c}>{c}</option>)}
            </select></label>}
          </div>
          {demo ? <button onClick={() => download(labels[side],examples[kind][side])}>Download sample</button>
            : <button onClick={() => update(side,group.filter((_,i) => i!==index))}>Remove {label}</button>}
        </fieldset>;
      })}
    </div>)}</div>
    <div className="review-actions">
      <label>Currency for all files<select disabled={busy} value={unit} onChange={e => {invalidate(); setUnit(e.target.value);}}>
        <option value="">Select currency</option>{currencies.map(c => <option key={c}>{c}</option>)}
      </select></label>
      {etsy && <label>Days after deposit<select disabled={busy} value={days} onChange={e => {invalidate();setDays(e.target.value);}}>
        {Array.from({length:32},(_,i) => <option key={i} value={i}>{i===0 ? 'Same day' : 'Up to ' + i + (i===1 ? ' day' : ' days')}</option>)}
      </select></label>}
      <button className="primary" disabled={busy || !unit || files.some(group => !group.length)}
        onClick={() => run(files, unit, days)}>{busy ? 'Reading…' : etsy ? 'Check payouts' : 'Check prices'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {result && <Results report={result} filename={(demo ? 'example-' : '') + kind} demo={demo} />}
    <noscript>Enable JavaScript to process your files in this tab.</noscript>
  </section>;
}
