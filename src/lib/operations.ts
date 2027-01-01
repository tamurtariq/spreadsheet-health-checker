import { readTable } from './importReview';
import type { Report } from './sellerChecks';

export type Workflow = 'contacts' | 'stock';
export type Input = { table: ReturnType<typeof readTable>; first: string; second: string; quantity: string };
export type Field = { current: string; incoming: string };

export const fixtures = {
  contacts: [
    'Record ID,Email,Region,Company\n001,ada@example.com,West,Acorn\n002,lee@example.com,,Linden\n003,jo@example.com,East,Pine',
    'Email,Record ID,Company,Region\nada@example.com,001,,East\nlee@example.com,002,Linden,West\nother@example.com,003,Oak,South\nnew@example.com,,Elm,North',
  ],
  stock: [
    'SKU,Location,On hand (current)\n001,North,12\n001,South,8\n002,North,4\n003,South,6',
    'SKU,Location,Counted\n001,North,10\n001,South,8\n002,North,4\n004,North,1',
    'SKU,Location,On hand (current)\n001,North,12\n001,South,8\n002,North,3\n003,South,6',
  ],
};

export function input(text: string, kind: Workflow, slot: number): Input {
  const table = readTable(text);
  if (!table.rows.length) throw Error('Include at least one data row below the header.');
  if (table.columns.some(c => c.length > 120)) throw Error('Shorten headers to 120 characters or fewer.');
  const find = (...aliases: string[]) => {
    for (const alias of aliases) {
      const hits = table.columns.filter(c => c.toLowerCase() === alias);
      if (hits.length === 1) return hits[0];
      if (hits.length > 1) throw Error('Rename headers that differ only in case.');
    }
    return '';
  };
  return kind === 'contacts'
    ? { table, first: find('record id','contact id','hs_object_id','record id - contacts'), second: find('email','email address','primary email'), quantity: '' }
    : { table, first: find('sku','variant sku'), second: find('location','location name'),
        quantity: slot === 1 ? find('counted','count','physical count','quantity','on hand (new)') : find('on hand (current)','on hand') };
}

function validate(file: Input, names: string[], label: string) {
  if (new Set(names).size !== names.length || names.some(c => !file.table.columns.includes(c))) {
    throw Error('Choose distinct columns in ' + label + '.');
  }
}

export function properties(file: Input) {
  return file.table.columns.filter(c => c !== file.first && c !== file.second);
}

export function commonFields(current: Input, incoming: Input) {
  const shared = properties(current).filter(c => properties(incoming).includes(c));
  return shared.map(name => ({current: name, incoming: name}));
}

type Index = Map<string, number[]>;
function add(map: Index, key: string, i: number) {
  if (!key) return;
  const list = map.get(key);
  if (list) list.push(i);
  else map.set(key, [i]);
}

function contacts(file: Input, label: string) {
  validate(file, [file.first, file.second].filter(Boolean), label);
  const a = file.table.columns.indexOf(file.first), b = file.table.columns.indexOf(file.second);
  const ids: Index = new Map(), emails: Index = new Map();
  const rows = file.table.rows.map((cells,i) => {
    const id = cells[a] ?? '', email = cells[b]?.toLowerCase() ?? '';
    if (id.length > 256 || email.length > 320) throw Error(label + ' record ' + (i+1) + ' has an unusually long identifier. Check the mapping.');
    // Also index padded values so a dirty duplicate cannot make a clean row look unique.
    add(ids,id.trim(),i);
    add(emails,email.trim(),i);
    return { id, email, cells };
  });
  return { rows, ids, emails };
}

export function contactCheck(current: Input, incoming: Input, fields: Field[]): Report {
  if (!(current.first && incoming.first) && !(current.second && incoming.second)) {
    throw Error('Map Record ID or email in both files.');
  }
  if ((incoming.first && !current.first) || (incoming.second && !current.second)) {
    throw Error('Map each incoming identifier in the export too, or deselect it in the import.');
  }
  if (!fields.length || fields.length > 12) throw Error('Choose between 1 and 12 properties to compare.');
  for (const side of ['current','incoming'] as const) {
    const file = side === 'current' ? current : incoming;
    validate(file, [file.first, file.second].filter(Boolean).concat(fields.map(f => f[side])), side);
  }
  const columns = fields.map(f => [current.table.columns.indexOf(f.current), incoming.table.columns.indexOf(f.incoming)]);
  const base = contacts(current, 'Export'), batch = contacts(incoming, 'Import');
  const rows: string[][] = [];
  const decisions = batch.rows.map(({id,email}) => {
    if (!id && !email) return 'Missing identifier';
    if (id !== id.trim() || (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return 'Check identifier';
    if ((batch.ids.get(id)?.length ?? 0) > 1 || (batch.emails.get(email)?.length ?? 0) > 1) return 'Duplicate import';
    const ids = base.ids.get(id) ?? [], emails = base.emails.get(email) ?? [];
    if (ids.length > 1 || emails.length > 1) return 'Ambiguous export';
    if (id && !ids.length) return emails.length ? 'ID conflict' : 'Unknown ID';
    const index = ids[0] ?? emails[0];
    if (index === undefined) return 'No email match';
    const existing = base.rows[index];
    if (existing.id.trim() !== existing.id || existing.email.trim() !== existing.email) return 'Check export ID';
    if (id && email && existing.email !== email) return 'Email conflict';
    return index;
  });
  // An ID-only row and an email-only row can point to the very same contact.
  const destinations = new Set<number>(), repeated = new Set<number>();
  for (const d of decisions) if (typeof d === 'number') {
    if (destinations.has(d)) repeated.add(d);
    destinations.add(d);
  }
  decisions.forEach((d,i) => {
    const record = batch.rows[i];
    const key = record.id || record.email;
    const ref = String(i+1);
    if (typeof d === 'string' || repeated.has(d)) {
      rows.push([typeof d === 'string' ? d : 'Repeated target', ref, typeof d === 'number' ? String(d+1) : '', key, '', '', '']);
      return;
    }
    const before = base.rows[d];
    let changes = 0;
    columns.forEach(([a,b],j) => {
      const old = before.cells[a], next = record.cells[b];
      if (!next || next === old) return;
      const status = !next.trim() ? 'Whitespace only' : old ? 'Overwrite risk' : 'Fill blank';
      rows.push([status,ref,String(d+1),key,fields[j].current,old,next]);
      changes++;
    });
    if (!changes) rows.push(['Matched',ref,String(d+1),key,'','','']);
  });
  return {headers:['Result','Import row','Export row','Identifier','Property','Current','Incoming'], rows};
}

function inventory(file: Input, label: string, physical = false) {
  validate(file,[file.first,file.second,file.quantity],label);
  const [a,b,c] = [file.first,file.second,file.quantity].map(name => file.table.columns.indexOf(name));
  const keys: Index = new Map();
  const data = file.table.rows.map((cells,i) => {
    const sku = cells[a], location = cells[b], raw = cells[c];
    if (!sku.trim() || sku !== sku.trim() || !location.trim() || location !== location.trim()) {
      throw Error(label + ' record ' + (i+1) + ' needs a SKU and location without outer spaces.');
    }
    const key = JSON.stringify([sku,location]);
    add(keys,key,i);
    const qty = /^-?\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && (!physical || Number(raw) >= 0) ? Number(raw) : null;
    return {sku, location, raw, qty};
  });
  return {keys, data};
}

export function stockCheck(snapshot: Input, count: Input, fresh?: Input): Report {
  const original = inventory(snapshot,'Snapshot'), actual = inventory(count,'Count',true);
  const latest = fresh && inventory(fresh,'Refresh');
  const keys = new Set([...original.keys.keys(), ...actual.keys.keys(), ...(latest?.keys.keys() ?? [])]);
  const rows: string[][] = [];
  for (const key of keys) {
    const a = original.keys.get(key) ?? [], b = actual.keys.get(key) ?? [], c = latest?.keys.get(key) ?? [];
    const start = original.data[a[0]], seen = actual.data[b[0]], end = latest?.data[c[0]];
    const {sku,location} = start ?? seen ?? end!;
    const duplicate = [a,b,c].some(group => group.length > 1);
    let status = 'Matched', delta = '';
    if (duplicate) status = 'Duplicate key';
    else if (!start) status = 'Missing snapshot';
    else if (start.qty === null) status = 'Check snapshot';
    else if (!seen) status = 'Uncounted';
    else if (seen.qty === null) status = 'Invalid count';
    else if (latest && !end) status = 'Missing refresh';
    else if (end && end.qty === null) status = 'Check refresh';
    else if (end && end.qty !== start.qty) status = 'Stock changed';
    else {
      const diff = BigInt(seen.qty) - BigInt(start.qty);
      delta = diff.toString();
      if (diff !== 0n) status = diff > 0n ? 'Surplus' : 'Shortage';
    }
    const refs = [a,b,c].map((group,i) => group.length ? 'SCL'[i] + ' ' + group.map(n => n+1).join(',') : '').filter(Boolean);
    rows.push([status, sku, location, a.length === 1 ? start.raw : '', b.length === 1 ? seen.raw : '',
      ...(latest ? [c.length === 1 ? end!.raw : ''] : []), delta, refs.join(' / ')]);
  }
  return {headers:['Result','SKU','Location','Snapshot','Count',...(latest ? ['Latest'] : []),'Variance','Records'],rows};
}
