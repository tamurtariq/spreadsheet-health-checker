import { projects } from './projects';

export const sellerTools = {
  etsy: { path: '/etsy-payout-reconciliation', name: 'Etsy Payout Reconciliation', description: 'Match Etsy Payments deposits to bank credits by amount and date. Find unsettled payouts, repeated amounts and unmatched credits across two months.' },
  shopify: { path: '/shopify-price-checker', name: 'Shopify Price Checker', description: 'Compare supplier target prices with up to three Shopify product exports by SKU. Download price differences, missing SKUs and duplicates.' },
};

export const operationTools = {
  contacts: { path: '/hubspot-import-checker', name: 'HubSpot Import Checker', description: 'Compare a contact CSV with a HubSpot export before importing. Find possible overwrites, conflicting emails and duplicate targets without connecting your CRM.' },
  stock: { path: '/shopify-inventory-reconciliation', name: 'Shopify Inventory Reconciliation', description: 'Compare physical counts with Shopify inventory by SKU and location. Flag shortages, missed counts and stock changes since the original export.' },
};

export const groupTools = {
  join: { path: '/csv-join-checker', name: 'CSV Join Checker', description: 'Preview left join row counts before merging CSV files. Find duplicate matches and missing keys, then test whether a second key prevents extra rows.' },
  totals: { path: '/csv-reconciliation', name: 'CSV Reconciliation by Group', description: 'Compare totals by order, SKU or another shared key across two CSV files. Find split shipments, missing groups and differences hidden by equal totals.' },
};

export const batchTools = {
  split: { path:'/csv-splitter', name:'CSV Splitter', description:'Split a CSV by rows and exact byte size. Keep orders or product variants together and download a ZIP with headers and a record of every part.' },
  combine: { path:'/combine-csv-files', name:'Combine CSV Files', description:'Stack CSV files by column name, map renamed fields and preview missing values. Optionally trace each row back to its source file.' },
};

export const ruleTools = {
  template: { path:'/csv-template-validator', name:'CSV Template Validator', description:'Check CSV headers, required fields and duplicate IDs against an import template. Save reusable rules and download passing rows, exceptions and a summary.' },
  picklist: { path:'/csv-picklist-mapper', name:'CSV Picklist Mapper', description:'Validate a CSV column against allowed dropdown values. Map known aliases to approved options, flag unknown values and export corrected rows for your CRM.' },
};

export const referenceTools = {
  foreign: { path:'/csv-foreign-key-checker', name:'CSV Foreign Key Checker', description:'Check CSV foreign keys against a parent file. Find orphan rows, duplicate parent IDs and unused records. Download verified rows and a separate review list.' },
  remap: { path:'/csv-id-remapper', name:'CSV ID Remapper', description:'Replace old IDs in a CSV using an ID mapping file. Verify every replacement against a destination export and hold missing or ambiguous links for review.' },
};

export const changeTools = {
  update: { path:'/update-csv-by-id', name:'Update CSV by ID', description:'Update selected columns in a master CSV from a second file. Skip blank updates, preview changed rows and download the revised file and an audit report.' },
  rollback: { path:'/csv-import-rollback', name:'CSV Import Rollback', description:'Compare before, after and current CSV exports to plan an import rollback. Flag later edits and download proposed corrections without connecting to your CRM.' },
};

export const listTools = {
  merge: { path:'/merge-duplicate-rows', name:'Merge Duplicate Rows', description:'Merge duplicate CSV rows by ID or two columns. Fill missing fields, keep conflicting records separate and trace every row in a downloadable report.' },
  subtract: { path:'/csv-list-subtraction', name:'CSV List Subtraction', description:'Remove rows in one CSV that appear in another. Match opt-outs by email or ID, save excluded rows and review missing keys locally in your browser.' },
};

export const transferTools = {
  lookup: { path:'/csv-lookup', name:'CSV Lookup', description:'Match two CSV files by one or two columns. Add values without multiplying rows, and download a report of duplicate keys and missing matches.' },
  mapper: { path:'/csv-column-mapper', name:'CSV Column Mapper', description:'Map CSV columns to an import template, set fixed values and check required fields. Download the mapped file and a separate row report.' },
};

const [compare, health, cleaner] = [
  { path: '/diff', name: 'CSV Import Checker', description: 'Compare two CSV exports by ID for free. Optionally check approved updates for missed and unexpected edits. Excel cell and formula comparison requires Pro or Team.' },
  { path: '/spreadsheet-health-checker', name: 'Spreadsheet Health Checker', description: 'Scan Excel or CSV files locally for formula, data and structural issues. Export findings as CSV.' },
  { path: '/lead-csv-cleaner', name: 'Lead CSV Cleaner', description: 'Preview email format and whitespace issues for free. Advanced cleaning and CSV download require Pro or Team.' },
];

// The homepage and every navigation menu share this order and membership.
export const categories = [
  { id:'office-tools', label:'Compare', title:'Compare and match records', tools:[compare, ruleTools.template, transferTools.lookup, referenceTools.remap, groupTools.join, groupTools.totals] },
  { id:'prepare-csv', label:'Prepare CSV', title:'Prepare CSV files for import', tools:[transferTools.mapper, ruleTools.picklist, changeTools.update, changeTools.rollback, batchTools.combine, batchTools.split] },
  { id:'data-quality', label:'Data quality', title:'Check data quality', tools:[referenceTools.foreign, listTools.merge, listTools.subtract, operationTools.contacts, health, cleaner] },
  { id:'seller-tools', label:'Sellers', title:'For online sellers', tools:[operationTools.stock, sellerTools.etsy, sellerTools.shopify] },
];
export const utilities = categories.flatMap(category=>category.tools);

export function toolCatalog(origin: string) {
  return [
    ...utilities.map(({ path, ...tool }) => ({ ...tool, url: origin + path, kind: 'browser' })),
    ...projects.map(p => ({
      name: p.name, description: p.summary, url: origin + '/open-source/' + p.slug + '/',
      kind: 'developer', repository: 'https://github.com/tamurtariq/' + p.slug, version: p.version,
    })),
  ];
}
