import Papa from 'papaparse';

export type Report = { headers: string[]; rows: string[][] };

export const isIssue = (row: string[]) => row[0] !== 'Matched' && row[0] !== 'Image row' && row[0] !== 'Fill blank';
export function exportReport(report: Report) {
  // Keep computed decimals exact, including negative values beyond Number precision.
  if (report.headers.includes('Net change')) {
    const numeric = new Set(['Left total', 'Right total', 'Net change']);
    const safe = report.rows.map(row => row.map((cell,i) =>
      numeric.has(report.headers[i]) && /^-?\d+(?:\.\d+)?$/.test(cell) ? cell :
      /^\s*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell));
    return Papa.unparse([report.headers, ...safe]);
  }
  // Negative differences are computed by this tool. Keep them numeric for totals.
  const delta = report.headers.findIndex(h => h === 'Difference' || h === 'Variance');
  const rows = report.rows.map(row => row.map((cell, i) =>
    i === delta && /^-\d+(?:\.\d{2})?$/.test(cell) ? Number(cell) : cell));
  return Papa.unparse([report.headers, ...rows], { escapeFormulae: /^\s*[=+@-]|^[\t\r\n]/ });
}
