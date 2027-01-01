import Papa from 'papaparse';
import type { Cell, ParsedFile } from './parser';

export async function parseCsvRows(file: File): Promise<ParsedFile> {
  const { data, errors } = Papa.parse<string[]>(await file.text(), { skipEmptyLines: false });
  if (errors.some(e => e.type === 'Quotes')) {
    throw new Error('Invalid CSV quoting. Check the file before continuing.');
  }
  const last = data.at(-1);
  if (last?.length === 1 && last[0] === '') data.pop();
  const cells: Cell[] = [];
  let colCount = 0;
  data.forEach((record, row) => {
    colCount = Math.max(colCount, record.length);
    record.forEach((value, col) => {
      if (value !== '') cells.push({ row, col, value, formattedValue: value });
    });
  });
  if (!cells.length) throw new Error('Choose a CSV with at least one populated cell.');
  return {
    fileName: file.name, fileType: 'csv', parsedAt: new Date(),
    sheets: [{ name: 'Sheet1', cells, rowCount: data.length, colCount }],
  };
}
