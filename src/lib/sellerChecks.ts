import Papa from 'papaparse';
import { readTable } from './importReview';

export type Kind = 'etsy' | 'shopify';
export type Source = {
  name: string;
  table: ReturnType<typeof readTable>;
  key: string;
  amount: string;
  currency: string;
  dateFormat: 'ISO' | 'MDY' | 'DMY';
};
export type Report = { headers: string[]; rows: string[][] };
export const currencies = ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'NZD', 'INR', 'SGD', 'HKD', 'PKR', 'ZAR', 'PLN', 'SEK', 'DKK', 'NOK', 'CHF', 'MXN', 'BRL', 'TRY'];
export const examples = {
  etsy: [
    'Deposit Date,Amount,Currency\n2026-10-31,120.50,USD\n2026-11-02,84,USD\n2026-11-03,42,USD',
    'Posted Date,Credit,Currency\n2026-11-02,120.50,USD\n2026-11-03,84,USD\n2026-11-04,84,USD\n2026-11-05,10,USD',
  ],
  shopify: [
    'SKU,Target Price\nMUG-01,18.00\nMUG-02,21.00\nTEA-03,12.50',
    'Handle,Variant ID,Variant SKU,Variant Price,Image Src\nmug,001,MUG-01,18,\nmug,002,MUG-02,19,\nmug,,,,https://example.com/mug.jpg\ntea,004,TEA-04,15,',
  ],
};

function find(columns: string[], aliases: string[]) {
  for (const alias of aliases) {
    const hits = columns.filter(c => c.toLowerCase() === alias);
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) throw Error('Rename column headers that differ only in case.');
  }
  return '';
}

export function source(text: string, name: string, kind: Kind, right: boolean): Source {
  const table = readTable(text);
  if (!table.rows.length) throw Error('Include at least one data row.');
  const pick = (...names: string[]) => find(table.columns, names);
  const etsy = kind === 'etsy';
  const key = etsy ? (right ? pick('posted date', 'posting date', 'transaction date', 'date')
    : pick('deposit date', 'date sent', 'date')) : pick('variant sku', 'sku', 'supplier sku');
  const amount = etsy ? (right ? pick('credit', 'credit amount', 'amount', 'deposit')
    : pick('deposit amount', 'amount', 'net deposit', 'net')) : right ? pick('variant price', 'price') : pick('target price', 'retail price', 'price');
  return { name, table, key, amount, currency: pick('currency', 'currency code'), dateFormat: 'ISO' };
}

// Convert only strictly formatted amounts. Reject ambiguous separators and excess precision.
function cents(input: string) {
  const s = input.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)) return null;
  const [whole, fraction = ''] = s.replaceAll(',', '').split('.');
  const value = Number(whole + fraction.padEnd(2, '0'));
  return Number.isSafeInteger(value) ? value : null;
}
function money(value: number) {
  return (value < 0 ? '-' : '') + Math.floor(Math.abs(value) / 100) + '.' + String(Math.abs(value) % 100).padStart(2, '0');
}
function day(input: string, format: Source['dateFormat']) {
  const s = input.trim();
  const iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (!iso && (!local || format === 'ISO')) return null;
  const [y,m,d] = iso ? iso.slice(1).map(Number) : [Number(local![3]), Number(local![format === 'MDY' ? 1 : 2]), Number(local![format === 'MDY' ? 2 : 1])];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.getTime() / 86400000 : null;
}

function records(file: Source, unit: string, label: string) {
  const { columns, rows } = file.table;
  const a = columns.indexOf(file.key), b = columns.indexOf(file.amount);
  const c = columns.indexOf(file.currency);
  if (a < 0 || b < 0 || a === b || a === c || b === c) throw Error(label + ' needs distinct columns. Check the mapping.');
  if (!currencies.includes(unit)) throw Error('Confirm a single currency for all files.');
  return rows.map((row, i) => {
    const ref = label + ' #' + (i + 1);
    if (c >= 0 && row[c].trim().toUpperCase() !== unit) throw Error(ref + ' needs currency ' + unit + '. Split currencies before checking.');
    return { ref, key: row[a], value: cents(row[b]), row };
  });
}

type Transfer = { ref: string; date: string; dateKey: number; amount: number };
function transfers(files: Source[], unit: string, prefix: string) {
  return files.flatMap((file, i) => records(file, unit, prefix + (i+1)).map(({ref, key, value}) => {
    const dateKey = day(key, file.dateFormat);
    if (dateKey === null) throw Error(ref + ' has an invalid date. Check its date format.');
    if (value === null || value <= 0) throw Error(ref + ' needs a positive amount like 120.50. Use only paid deposits and incoming credits.');
    return {ref, date: key, dateKey, amount: value};
  }));
}
function indexBy<T>(rows: T[], key: (r: T) => string | number) {
  const map = new Map<string | number, T[]>();
  for (const row of rows) {
    const k = key(row);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(row);
  }
  return map;
}
const bucket = (amount: number, date: number) => amount + '/' + date;
function ledger(rows: Transfer[]) {
  return { dates: indexBy(rows, r => bucket(r.amount, r.dateKey)), amounts: indexBy(rows, r => r.amount) };
}

// Limit the preview of candidates per row, even for 20,000 identical amounts.
// Both directions must agree before a pair can leave the exception list.
function candidates(row: Transfer, other: ReturnType<typeof ledger>, window: number, direction: number) {
  const refs: string[] = [];
  let count = 0;
  for (let i = 0; i <= window; i++) {
    const hits = other.dates.get(bucket(row.amount, row.dateKey + i * direction));
    if (!hits) continue;
    count += hits.length;
    if (refs.length < 5) refs.push(...hits.slice(0, 5 - refs.length).map(r => r.ref));
  }
  return { count, refs: refs.join(', ') + (count > 5 ? ' (+' + (count-5) + ')' : '') };
}
export function payouts(left: Source[], right: Source[], unit: string, window: number): Report {
  if (!Number.isInteger(window) || window < 0 || window > 31) throw Error('Choose 0 to 31 calendar days.');
  const deposits = transfers(left, unit, 'E'), credits = transfers(right, unit, 'B');
  const etsy = ledger(deposits), bank = ledger(credits);
  const creditDates = new Map(credits.map(row => [row.ref, row.date]));
  const paired = new Set<string>();
  const rows: string[][] = [];
  function check(row: Transfer, outgoing: boolean) {
    const own = outgoing ? etsy : bank, other = outgoing ? bank : etsy;
    const hits = candidates(row, other, window, outgoing ? 1 : -1);
    const same = own.dates.get(bucket(row.amount, row.dateKey))!.length;
    const repeated = own.amounts.get(row.amount)!.length > 1 || (other.amounts.get(row.amount)?.length ?? 0) > 1;
    const status = same > 1 ? 'Possible duplicate' : !hits.count ? (outgoing ? 'Unsettled' : 'Bank only')
      : hits.count > 1 ? 'Ambiguous' : repeated ? 'Repeated amount' : 'Matched';
    if (status === 'Matched') paired.add(hits.refs);
    rows.push([status, row.ref, row.date, money(row.amount), unit, hits.refs, String(hits.count), status === 'Matched' ? creditDates.get(hits.refs)! : '']);
  }
  for (const row of deposits) check(row, true);
  for (const row of credits) if (!paired.has(row.ref)) check(row, false);
  return { headers: ['Result', 'Source', 'Date', 'Amount', 'Currency', 'Other rows', 'Candidates', 'Matched credit date'], rows };
}

export function prices(list: Source, shops: Source[], unit: string): Report {
  const targets = records(list, unit, 'List');
  const lookup = indexBy(targets, r => r.key);
  const rows: string[][] = [];
  for (const [i, shop] of shops.entries()) {
    const store = 'Store ' + (i + 1);
    const pick = (...names: string[]) => shop.table.columns.indexOf(find(shop.table.columns, names));
    const id = pick('variant id', 'variant_id'), handle = pick('handle','url handle');
    const image = pick('image src','product image url','image url');
    const identity = [id, pick('option1 value'), pick('option2 value'), pick('option3 value'), pick('title'), pick('barcode','variant barcode')];
    const catalog = records(shop, unit, store);
    const bySku = indexBy(catalog, r => r.key);
    for (const {key, value, row, ref} of catalog) {
      const matches = lookup.get(key) ?? [];
      const target = matches.length === 1 && key.trim() && key === key.trim() ? matches[0] : undefined;
      const imageOnly = !key && !row[shop.table.columns.indexOf(shop.amount)] && row[image] && !identity.some(j => row[j]);
      let status = 'Matched';
      if (imageOnly) status = 'Image row';
      else if (!key.trim() || key.trim() !== key) status = 'Check SKU';
      else if (bySku.get(key)!.length > 1) status = 'Duplicate store SKU';
      else if (matches.length > 1) status = 'Duplicate list SKU';
      else if (!target) status = 'Store only';
      else if (value === null || target.value === null) status = 'Invalid price';
      else if (value !== target.value) status = 'Price mismatch';
      rows.push([status, ref, key, row[handle] ?? '', row[id] ?? '', value === null ? '' : money(value),
        target?.value != null ? money(target.value) : '', status === 'Price mismatch' ? money(value! - target!.value!) : '',
        unit, target?.ref ?? '']);
    }
    for (const {key, value, ref} of targets) {
      const invalid = !key.trim() || key.trim() !== key;
      const duplicate = lookup.get(key)!.length > 1;
      if (!invalid && !duplicate && bySku.has(key)) continue;
      rows.push([invalid ? 'Check list SKU' : duplicate ? 'Duplicate list SKU' : 'List only',
        store, key, '', '', '', value === null ? '' : money(value), '', unit, ref]);
    }
  }
  return { headers: ['Result', 'Source', 'SKU', 'Handle', 'Variant ID', 'Store price', 'Target', 'Difference', 'Currency', 'List row'], rows };
}

export const isIssue = (row: string[]) => row[0] !== 'Matched' && row[0] !== 'Image row' && row[0] !== 'Fill blank';
export function exportReport(report: Report) {
  // Negative differences are computed by this tool. Keep them numeric for totals.
  const delta = report.headers.findIndex(h => h === 'Difference' || h === 'Variance');
  const rows = report.rows.map(row => row.map((cell, i) =>
    i === delta && /^-\d+(?:\.\d{2})?$/.test(cell) ? Number(cell) : cell));
  return Papa.unparse([report.headers, ...rows], { escapeFormulae: /^\s*[=+@-]|^[\t\r\n]/ });
}
