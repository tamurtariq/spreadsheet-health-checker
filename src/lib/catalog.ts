import { projects } from './projects';

export const utilities = [
  { path: '/diff', name: 'CSV Import Checker', description: 'Compare two CSV exports by ID for free. Optionally check approved updates for missed and unexpected edits. Excel cell and formula comparison requires Pro or Team.' },
  { path: '/spreadsheet-health-checker', name: 'Spreadsheet Health Checker', description: 'Scan Excel or CSV files locally for formula, data and structural issues. Export findings as CSV.' },
  { path: '/lead-csv-cleaner', name: 'Lead CSV Cleaner', description: 'Preview email format and whitespace issues for free. Advanced cleaning and CSV download require Pro or Team.' },
];

export function toolCatalog(origin: string) {
  return [
    ...utilities.map(({ path, ...tool }) => ({ ...tool, url: origin + path, kind: 'browser' })),
    ...projects.map(p => ({
      name: p.name, description: p.summary, url: origin + '/open-source/' + p.slug + '/',
      kind: 'developer', repository: 'https://github.com/tamurtariq/' + p.slug, version: p.version,
    })),
  ];
}
