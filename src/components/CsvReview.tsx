import { useEffect, useRef, useMemo, useState } from 'react';
import { exportReport, isIssue, type Report } from '../lib/csvReport';
import '../styles/import-review.css';
import '../styles/seller-check.css';

export function download(name: string, csv: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function Results({ report, filename, demo, children }: {report: Report; filename: string; demo: boolean; children?: React.ReactNode}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [report]);
  const [filter, setFilter] = useState('All rows');
  const [page, setPage] = useState(0);
  const {issues, ordered, statuses} = useMemo(() => {
    const issues = report.rows.filter(isIssue);
    const ordered = [...issues, ...report.rows.filter(row => !isIssue(row))];
    return { issues, ordered, statuses: [...new Set(ordered.map(r => r[0]))] };
  }, [report]);
  const rows = filter === 'All rows' ? ordered : filter === 'Exceptions' ? issues : ordered.filter(r => r[0] === filter);
  const offset = page * 25;
  return <div className="seller-result">
    <h2 ref={heading} tabIndex={-1} role="status">{demo && 'Example · '}{issues.length} {issues.length === 1 ? 'exception' : 'exceptions'} in {ordered.length} report rows</h2>
    {children}
    <div className="review-actions">
      <label>Show results
        <select value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
          {['All rows','Exceptions',...statuses].map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
      <button disabled={!issues.length} onClick={() => download(filename + '-exceptions', exportReport({...report, rows: issues}))}>Download exceptions</button>
      <button onClick={() => download(filename + '-full', exportReport(report))}>Full report CSV</button>
    </div>
    <p className="seller-hint">Downloads include all rows of the chosen report regardless of the filter. Import ID columns as text to keep leading zeros.</p>
    <div className="scroll-table" role="region" aria-label="Review results" tabIndex={0}>
      <table>
        <thead><tr>{report.headers.map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.slice(offset,offset+25).map((row,i) => <tr key={i}>{row.map((v,j) =>
          <td key={j} data-label={report.headers[j]}>{j ? v || '—' : <span data-ok={!isIssue(row)}>{v}</span>}</td>)}</tr>)}</tbody>
      </table>
    </div>
    {rows.length === 0 && <p>No rows in this view.</p>}
    {rows.length > 25 && <div className="review-actions">
      <button disabled={!page} onClick={() => setPage(page-1)}>Previous</button>
      <span>{offset+1}–{Math.min(offset+25,rows.length)} of {rows.length}</span>
      <button disabled={offset+25 >= rows.length} onClick={() => setPage(page+1)}>Next</button>
    </div>}
  </div>;
}

export function Column({label, columns, value, change, optional = false}: {
  label: string; columns: string[]; value: string; change: (s: string) => void; optional?: boolean;
}) {
  return <label>{label}
    <select value={value} onChange={e => change(e.target.value)}>
      <option value="">{optional ? 'Ignore' : 'Select column'}</option>
      {columns.map(c => <option key={c}>{c}</option>)}
    </select>
  </label>;
}
