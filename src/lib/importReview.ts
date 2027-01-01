import Papa from 'papaparse';

export const sample = [
  'ID,Name,Region\n001,Ada,East\n002,Sam,East\n003,Lin,West',
  'ID,Name,Region\n003,Lin,West\n001,Ada,West\n002,Samuel,East',
  'ID,Region\n001,West\n002,North',
];

export function readTable(text: string) {
  return parseTable(text, false);
}

export function parseTable(text: string, allowSingleColumn: boolean) {
  const { data, errors } = Papa.parse<string[]>(text, {
    delimiter: ',', skipEmptyLines: true, preview: 20002,
  });
  if (errors.length || text.includes('\0')) throw Error('Use a valid UTF-8 CSV with balanced quotes.');
  const columns = data.shift()?.map(s => s.trim()) ?? [];
  if (columns.length < (allowSingleColumn ? 1 : 2) || columns.some(c => !c) || new Set(columns).size !== columns.length) {
    if (allowSingleColumn) throw Error('Include unique, nonblank column names.');
    throw Error('Include a header row with at least two unique, nonblank column names.');
  }
  if (data.length > 20000 || columns.length > 100 || data.length * columns.length > 250000) {
    throw Error('Split this file into fewer rows or columns. Limit per file is 20,000 records, 100 columns and 250,000 cells.');
  }
  const bad = data.findIndex(row => row.length !== columns.length);
  if (bad >= 0) throw Error(`Record ${bad + 1} has a different width from the header. Check commas and quotes.`);
  return { columns, rows: data };
}

type Table = ReturnType<typeof readTable>;
type Status = 'Added' | 'Removed' | 'Changed' | 'Expected' | 'Missed' | 'Unexpected' | 'Unknown ID';
type Entry = [Status, string, string, string, string, string];

function byKey(table: Table, key: string, source: string) {
  const col = table.columns.indexOf(key);
  if (col < 0) throw Error(`${source} needs a column named ${key}.`);
  const index = new Map<string, string[]>();
  table.rows.forEach((row, i) => {
    const id = row[col];
    if (!id.trim() || id !== id.trim() || index.has(id)) {
      throw Error(`${source}, record ${i + 1} has a blank, padded or duplicate key. Use a unique ID without outer spaces.`);
    }
    index.set(id, row);
  });
  return index;
}

// Approved updates are a rectangular patch to existing records. No inserts or deletes are authorized.
export function review(before: Table, after: Table, key: string, plan?: Table) {
  const names = before.columns;
  if (after.columns.length !== names.length || after.columns.some(c => !names.includes(c))) {
    throw Error('Before and after must have the same column names. Order can differ.');
  }
  if (plan && (!plan.rows.length || plan.columns.some(c => !names.includes(c)))) {
    throw Error('Provide at least one approved record and use only columns from the original export.');
  }
  const original = byKey(before, key, 'Before');
  const current = byKey(after, key, 'After');
  const desired = plan && byKey(plan, key, 'Approved changes');
  const entries: Entry[] = [];
  const fields = names.map((name, i) => ({ name, i, j: after.columns.indexOf(name), p: plan?.columns.indexOf(name) ?? -1 }))
    .filter(field => field.name !== key);
  for (const [id, old] of original) {
    const now = current.get(id);
    const target = desired?.get(id);
    if (!now) {
      entries.push(['Removed', id, '', '', '', '']);
      continue;
    }
    for (const { name, i, j, p } of fields) {
      if (target && p >= 0) {
        entries.push([now[j] === target[p] ? 'Expected' : 'Missed', id, name, old[i], target[p], now[j]]);
      } else if (old[i] !== now[j]) {
        entries.push([plan ? 'Unexpected' : 'Changed', id, name, old[i], old[i], now[j]]);
      }
    }
  }
  for (const id of current.keys()) if (!original.has(id)) entries.push(['Added', id, '', '', '', '']);
  for (const id of desired?.keys() ?? []) if (!original.has(id)) entries.push(['Unknown ID', id, '', '', '', '']);
  return entries;
}

export const labels = ['Result', 'Key', 'Field', 'Before', 'Target', 'After'];
export function reportCsv(entries: Entry[]) {
  return Papa.unparse([labels, ...entries], { escapeFormulae: /^[\s]*[=+@-]|^[\t\r]/ });
}
