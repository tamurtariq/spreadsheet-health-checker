import './importRules.test';
import './references.test';
import './recordChanges.test';
import './lists.test';
import './recovery.test';
import './transfer.test';
import './batch.test';
import './groups.test';
import './operations.test';
import './seller.test';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import HealthReport from '../src/components/HealthReport';
import * as XLSX from 'xlsx';
import { analyzeFile } from '../src/lib/engine';
import { parseFile, parseCSV } from '../src/lib/parser';

test('a CSV without formulas still produces a full report', async () => {
  const report = await analyzeFile({
    fileName: 'orders.csv', fileType: 'csv', parsedAt: new Date(),
    sheets: [{ name: 'Sheet1', cells: [{ row: 0, col: 0, value: 'ID' }], rowCount: 1, colCount: 1 }],
  });
  assert.equal(report.summary.totalFormulas, 0);
  assert.equal(report.score.score, 100);
});

test('workbook scan separates missing sheets, broken names and local cycles', async () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, {
    '!ref': 'A1:A7',
    A1: { t: 'n', v: 2, f: "'O''Brien data'!$A$1" },
    A2: { t: 'n', v: 0, f: 'Gone!A2' },
    A3: { t: 'e', v: 7, f: '1/0' },
    A4: { t: 'n', v: 0, f: 'A4' },
    A5: { t: 'n', v: 0, f: 'IF(FALSE,"Gone!A5",0)' },
    A6: { t: 'n', v: 0, f: '[Other.xlsx]Data!A6' },
    A7: { t: 'e', v: 23, f: '#REF!' },
  }, 'Summary');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[2]]), "O'Brien Data");
  book.Workbook = { Names: [{ Name: 'Tax', Ref: '#REF!' }, { Name: 'Valid', Ref: 'Summary!$A$1' }] };
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  const report = await analyzeFile(await parseFile(new File([bytes], 'test.xlsx')));
  const formulas = report.findings.filter(f => f.category === 'formula');
  assert.equal(report.summary.totalFormulas, 7);
  assert.deepEqual(formulas.map(f => [f.sheet, f.title, f.location?.row]), [
    ['Workbook', 'Broken Defined Name', undefined],
    ['Summary', '#REF! Error', 1],
    ['Summary', '#DIV/0! Error', 2],
    ['Summary', '#REF! Error', 6],
    ['Summary', 'Circular Reference Detected', undefined],
  ]);

  for (const pdfExport of [false, true]) {
    const html = renderToStaticMarkup(createElement(HealthReport, {
      report, limits: { pdfExport }, onNewAnalysis: () => {},
    }));
    assert.match(html, /Health Report: test.xlsx/);
    assert.match(html, /Broken Defined Name/);
    assert.equal(html.includes('Export Report (PDF)'), pdfExport);
  }
});

import { readTable, review, sample, reportCsv } from '../src/lib/importReview';
import { cleanFile } from '../src/lib/cleaningEngine';
import { indexToColumn } from '../src/lib/diff';

test('reordered records, approved edit, missed update and unrelated edit', () => {
  const [before, after, plan] = sample.map(readTable);
  const rows = review(before, after, 'ID', plan);
  assert.deepEqual(rows, [
    ['Expected', '001', 'Region', 'East', 'West', 'West'],
    ['Unexpected', '002', 'Name', 'Sam', 'Sam', 'Samuel'],
    ['Missed', '002', 'Region', 'East', 'North', 'East'],
  ]);
  assert.deepEqual(review(before, after, 'ID').map(r => r[0]), ['Changed','Changed']);
  assert.equal(indexToColumn(26), 'AA');
});

test('keyed comparison handles reordered headers, quoted commas, blanks and missing records', () => {
  const a = readTable('ID,Name\n01,"Last, First"\n2,B\n3,C');
  const b = readTable('Name,ID\n,2\n"Last, First",01\nD,4');
  const plan = readTable('Name,ID\n,2\nE,9');
  assert.deepEqual(review(a, b, 'ID', plan).map(r => r[0]), ['Expected','Removed','Added','Unknown ID']);
  assert.match(reportCsv(review(a,readTable('ID,Name\n01,=1+1'),'ID')), /'=1\+1/);
});

test('ambiguous inputs fail explicitly', () => {
  const t = readTable('id,name\n1,A');
  for (const id of ['', ' 2', '1']) {
    assert.throws(() => review(t, readTable('id,name\n1,A\n' + id + ',B'), 'id'), /key/);
  }
  assert.throws(() => readTable('id,name\n1,B,C'), /width/);
  assert.throws(() => readTable('id,id\n1,2'), /header/);
  assert.throws(() => review(t, readTable('id,value\n1,A'),'id'), /column/);
  assert.throws(() => review(t,t,'id',readTable('id,name')), /approved/);
  assert.throws(() => readTable('id,name\n' + '1,A\n'.repeat(20001)), /Split/);
});

async function workbook(rows: unknown[][]) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Data');
  return parseFile(new File([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], 'data.xlsx'));
}

test('zero, false and sparse ranges yield meaningful occupancy', async () => {
  const filled = await workbook(Array.from({length:11}, () => Array(10).fill(0)));
  assert.equal((await analyzeFile(filled)).findings.length, 0);
  const sparse = await workbook([[false], ...Array.from({length:9}, () => []), [...Array(9).fill(null),0]]);
  assert.match((await analyzeFile(sparse)).findings.find(f => f.title === 'High Sparsity')!.description, /108\/110/);
});

test('ignore text headers and repeated regions, report duplicate IDs', async () => {
  const book = await workbook([['ID','Region','Quantity'], [1,'West',8], [2,'West',9], [2,'East',10]]);
  assert.deepEqual((await analyzeFile(book)).findings.map(f => f.title), ['Duplicate Values in Column']);
});

test('keep contacts sharing an inbox and only remove identical copies', async () => {
  const file = await workbook([['Email','Name'],['a@example.com','Ada'],['a@example.com','Sam'],['a@example.com','Sam']]);
  assert.equal(cleanFile(file, {advancedCleaning:false}).cleanedRows.length, 3);
  const result = cleanFile(file);
  assert.equal(result.cleanedRows.length, 2);
  assert.equal(result.removedRows[0].row, 3);
});

test('CSV rows wider than header retain every column through cleaning', async () => {
  const parsed = await parseCSV(new File(['Email,Name\na@example.com,Ada,Extra\nb@example.com,Sam,More\n'], 'leads.csv'), false);
  assert.equal(parsed.sheets[0].rowCount, 3);
  assert.equal(cleanFile(parsed).cleanedRows[0][2], 'Extra');
  await assert.rejects(parseCSV(new File(['a,b\n1,"unfinished'], 'bad.csv'), false), /quoting/);
  assert.deepEqual([25,26,51,52,16383].map(indexToColumn), ['Z','AA','AZ','BA','XFD']);
});
