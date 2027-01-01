// Only approved posts enter the content collection or sitemap.
export const guideTools = {
  'left-join-duplicate-rows': { name: 'CSV Lookup', href: '/csv-lookup' },
  'map-csv-import-template': { name: 'CSV Column Mapper', href: '/csv-column-mapper' },
  'comparing-spreadsheet-versions': { name: 'CSV Import Checker', href: '/diff' },
  'data-quality-checks': { name: 'Lead CSV Cleaner', href: '/lead-csv-cleaner' },
  'excel-formula-errors': { name: 'Spreadsheet Health Checker', href: '/spreadsheet-health-checker' },
  patchtrial: { name: 'PatchTrial', href: '/open-source/patchtrial/' },
  procbox: { name: 'ProcBox', href: '/open-source/procbox/' },
};
export const publishedPosts = Object.keys(guideTools);

// Preserve the public links already used by the tools, guides and project listings.
export function canonicalPath(path) {
  const base = path.replace(/\/+$/, '');
  return base.startsWith('/open-source/') ? base + '/' : base || '/';
}
