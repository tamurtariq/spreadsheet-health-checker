import { parseTable } from './importReview';
import type { Report } from './csvReport';

export type Mode = 'join' | 'totals';
export type Source = {
  table: ReturnType<typeof parseTable>;
  key: string;
  detail: string;
  amount: string;
};

export const exampleFiles = [
  'Order,SKU,Ordered\n001,Red,2\n001,Blue,3\n002,Green,4\n003,Gold,2',
  'Order ID,Item,Shipped\n001,Red,1\n001,Blue,4\n002,Green,1\n002,Green,3\n004,Gold,2',
];

export function source(csv: string): Source {
  const table = parseTable(csv, true);
  if (!table.rows.length) throw Error('Include at least one data row.');
  if (table.columns.some(c => c.length > 120)) throw Error('Use headers of up to 120 characters.');
  return { table, key: table.columns[0], detail: '', amount: '' };
}

export function exampleSources() {
  return exampleFiles.map(csv => {
    const file = source(csv);
    return { ...file, detail: file.table.columns[1], amount: file.table.columns[2] };
  });
}

// Six decimal places, without rounding or a floating-point intermediate.
const scale = 1000000n;
function units(raw: string, label: string) {
  if (!/^[+-]?\d{1,24}(?:\.\d{1,6})?$/.test(raw)) {
    throw Error(label + ' needs a plain number with up to 24 whole digits and 6 decimal places.');
  }
  const [whole, fraction = ''] = raw.replace(/^[+-]/, '').split('.');
  return BigInt(whole + fraction.padEnd(6, '0')) * (raw.startsWith('-') ? -1n : 1n);
}

export function decimal(value: bigint) {
  const n = value < 0n ? -value : value;
  const tail = String(n % scale).padStart(6, '0').replace(/0+$/, '');
  return (value < 0n ? '-' : '') + String(n / scale) + (tail ? '.' + tail : '');
}

type Side = { refs: number[]; total: bigint };
type Group = { values: string[]; left: Side; right: Side };
type Groups = Map<string, Group>;

function append(groups: Groups, values: string[], side: 'left' | 'right', ref: number, amount: bigint) {
  const id = JSON.stringify(values);
  let group = groups.get(id);
  if (!group) {
    group = { values, left: { refs: [], total: 0n }, right: { refs: [], total: 0n } };
    groups.set(id, group);
  }
  group[side].refs.push(ref);
  group[side].total += amount;
}

function joinSize(groups: Groups) {
  let output = 0, unmatched = 0;
  for (const { left, right } of groups.values()) {
    output += left.refs.length * Math.max(1, right.refs.length);
    if (!right.refs.length) unmatched += left.refs.length;
  }
  return { output, unmatched };
}

export function checkGroups(mode: Mode, left: Source, right: Source) {
  const totals = mode === 'totals';
  const paired = Boolean(left.detail);
  if (paired !== Boolean(right.detail)) throw Error('Select the second key in both files or leave both empty.');
  const parents: Groups = new Map();
  const groups: Groups = paired ? new Map() : parents;
  function index(file: Source, side: 'left' | 'right') {
    const { columns, rows } = file.table;
    const keys = [file.key, ...(paired ? [file.detail] : [])];
    const fields = totals ? [...keys, file.amount] : keys;
    if (new Set(fields).size !== fields.length || fields.some(c => !columns.includes(c))) {
      throw Error('Choose distinct columns for each field in the ' + side + ' file.');
    }
    const indexes = keys.map(c => columns.indexOf(c));
    const quantity = columns.indexOf(file.amount);
    let sum = 0n;
    rows.forEach((row,i) => {
      const label = (side === 'left' ? 'Left' : 'Right') + ' record ' + (i+1);
      const values = indexes.map(j => row[j]);
      if (values.some(v => !v || v.trim() !== v || v.length > 512)) {
        throw Error(label + ' needs nonblank keys up to 512 characters without outer spaces.');
      }
      const amount = totals ? units(row[quantity], label) : 0n;
      sum += amount;
      append(parents, [values[0]], side, i+1, amount);
      if (paired) append(groups, values, side, i+1, amount);
    });
    return sum;
  }

  const a = index(left, 'left'), b = index(right, 'right');
  const hidden = new Set<string>();
  const rows: string[][] = [];
  for (const { values, left: l, right: r } of groups.values()) {
    const x = l.refs.length, y = r.refs.length;
    const status = !x ? 'Right only' : !y ? 'Left only' : totals
      ? l.total === r.total ? 'Matched' : 'Different total'
      : y === 1 ? 'Matched' : x > 1 ? 'Many to many' : 'One to many';
    const result = [status, ...values];
    if (totals) {
      const parent = parents.get(JSON.stringify([values[0]]))!;
      const offset = paired && status !== 'Matched' && parent.left.refs.length > 0 &&
        parent.right.refs.length > 0 && parent.left.total === parent.right.total;
      if (offset) hidden.add(values[0]);
      result.push(x ? decimal(l.total) : '', y ? decimal(r.total) : '', x && y ? decimal(r.total - l.total) : '');
      if (paired) result.push(offset ? 'Yes' : '');
    } else {
      result.push(String(x), String(y), String(x * Math.max(1,y)), String(x * Math.max(0,y-1)));
    }
    rows.push([...result, l.refs.join(', '), r.refs.join(', ')]);
  }
  const headers = ['Result', 'Key', ...(paired ? ['Second key'] : []), ...(totals
    ? ['Left total', 'Right total', 'Net change', ...(paired ? ['Hidden by first key'] : [])]
    : ['Left rows','Right rows','Left join rows','Extra rows']), 'Left records', 'Right records'];
  const report: Report = { headers, rows };
  if (totals) return {
    report, summary: [
      ['Left total', decimal(a)], ['Right total', decimal(b)], ['Right − left', decimal(b-a)],
      ...(paired ? [['First keys hiding issues', String(hidden.size)]] : []),
    ],
  };
  const full = joinSize(groups);
  const first = paired ? joinSize(parents) : full;
  return {
    report, summary: [
      ['Left input rows', String(left.table.rows.length)],
      ['Left join rows', String(full.output)],
      ['Extra rows', String(full.output - left.table.rows.length)],
      ['Unmatched left rows', String(full.unmatched)],
    ],
    baseline: paired ? first : undefined,
  };
}
