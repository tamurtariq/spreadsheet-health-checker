import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import HealthReport from '../src/components/HealthReport';
import * as XLSX from 'xlsx';
import { analyzeFile } from '../src/lib/engine';
import { parseFile } from '../src/lib/parser';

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
