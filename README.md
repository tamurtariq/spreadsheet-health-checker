# FOVIQ Tools · CSV comparison, import checks and spreadsheet health

[Use the tools](https://tools.foviq.com/) · [Example CSVs](https://tools.foviq.com/csv-examples) · [Guides](https://tools.foviq.com/blog) · [RSS](https://tools.foviq.com/feed.xml) · [MIT license](LICENSE)

FOVIQ Tools is an open-source Astro and TypeScript application for comparing spreadsheets, preparing CSV imports and reconciling seller exports. The browser tools process selected files locally. You can try the workflows below without an account.

[![An import check flags two issues for ID 002. Sam changed to Samuel and East never changed to North.](docs/import-review.png)](https://tools.foviq.com/diff)

**Two changes were approved. Two fields changed. Only one was correct.** The example above uses fictional records. The missed update disappears from a two-file diff because the region stayed the same.

If the site won’t open, [get the standalone ZIP from GitHub](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/foviq-csv-offline.zip). Extract it, open `index.html` and select **Try an example**. No installation or network connection is required after download.

## Verify a CSV import in three steps

1. [Download the example ZIP](https://tools.foviq.com/examples/csv-import-review.zip) and unzip the three synthetic inputs and expected report.
2. Open [CSV Import Checker](https://tools.foviq.com/diff). Select before.csv, after.csv and approved.csv. Choose ID as the key.
3. Compare the files and check the report against expected.csv. Record 002 is still in East even though the approved value was North. The change from Sam to Samuel was never requested.

| ID | Field | Before | Target | After | Result |
| --- | --- | --- | --- | --- | --- |
| 001 | Region | East | West | West | Expected |
| 002 | Name | Sam | Sam | Samuel | Unexpected |
| 002 | Region | East | North | East | Missed |

The [comparison guide](https://tools.foviq.com/blog/comparing-spreadsheet-versions) explains why comparing row positions would miss the point when someone sorts a file.

## Reproduce a join error in five minutes

[Print the two-page lab (PDF)](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/FOVIQ-Join-Lab.pdf) · [See how the total jumps from 10 to 15 units](https://www.youtube.com/shorts/CvCeE1a32GI)

[Open the worksheet and answer key](docs/csv-lab.md) · [Watch the 39-second demo](https://youtu.be/otb7VRypbCo) · [Preview a join](https://tools.foviq.com/csv-join-checker)

Four orders total 10 units. After a merge on SKU alone, the same orders total 15. The exercise shows which two matches to remove and why a missing price still requires review.

## Choose a browser tool

| Task | Working examples and utilities |
| --- | --- |
| Compare and match | [CSV diff by ID](https://tools.foviq.com/diff) · [CSV lookup](https://tools.foviq.com/csv-lookup) · [Join row forecast](https://tools.foviq.com/csv-join-checker) · [Reconcile totals by group](https://tools.foviq.com/csv-reconciliation) |
| Prepare CSV files | [Map columns to a template](https://tools.foviq.com/csv-column-mapper) · [Combine exports](https://tools.foviq.com/combine-csv-files) · [Split by bytes, rows and groups](https://tools.foviq.com/csv-splitter) |
| Repeat import checks | [Validate a CSV against saved rules](https://tools.foviq.com/csv-template-validator) · [Map dropdown values](https://tools.foviq.com/csv-picklist-mapper) |
| Migrate relationships | [Check CSV foreign keys](https://tools.foviq.com/csv-foreign-key-checker) · [Remap CSV IDs](https://tools.foviq.com/csv-id-remapper) |
| Update and restore | [Update a master CSV by ID](https://tools.foviq.com/update-csv-by-id) · [Plan a CSV import rollback](https://tools.foviq.com/csv-import-rollback) |
| Clean lists | [Merge duplicate rows by ID](https://tools.foviq.com/merge-duplicate-rows) · [Subtract opt-outs and exclusions](https://tools.foviq.com/csv-list-subtraction) |
| Check data quality | [Spreadsheet Health Checker](https://tools.foviq.com/spreadsheet-health-checker) · [Lead CSV Cleaner](https://tools.foviq.com/lead-csv-cleaner) · [HubSpot Import Checker](https://tools.foviq.com/hubspot-import-checker) |
| Reconcile seller exports | [Etsy payouts](https://tools.foviq.com/etsy-payout-reconciliation) · [Shopify prices](https://tools.foviq.com/shopify-price-checker) · [Shopify inventory](https://tools.foviq.com/shopify-inventory-reconciliation) |

Two more reproducible cases show [why a left join turns four rows into six](https://tools.foviq.com/blog/left-join-duplicate-rows) and [how a missing email changes an import](https://tools.foviq.com/blog/map-csv-import-template). Each walkthrough includes downloadable inputs and an expected result.

Try the [duplicate contact sample](https://tools.foviq.com/examples/merge.zip) or [opt-out list sample](https://tools.foviq.com/examples/subtract.zip). Compare your output with expected.csv, then check the row report for the original record numbers of any exceptions.

## Work offline

[Download the offline ZIP](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/foviq-csv-offline.zip), extract it and open index.html in a modern browser. The import checker, left join preview, template validator, picklist mapper, foreign key checker, ID remapper, updater, rollback planner, duplicate merger, list subtraction tool and their examples run without a server or network connection. To build the archive from source, run `npm run offline` after installing dependencies.

## Run locally

Use Node.js 22.12 or later and npm. No Cloudflare login is needed to build the browser workflows.

```sh
git clone https://github.com/tamurtariq/spreadsheet-health-checker.git
cd spreadsheet-health-checker
npm ci
npm test
npm run build
node scripts/verify-release.mjs
npm run dev -- --background
```

Use `npm run dev -- status`, `npm run dev -- logs` and `npm run dev -- stop` to manage the development server. To preview the compiled Cloudflare Worker, run `npx wrangler dev --local` after the build. Local authentication testing also requires an initialized local D1 database. Do not connect a fork to the hosted resources. See [contributor setup](CONTRIBUTING.md).

## How it works

- [Import verification](src/lib/importReview.ts) matches by exact key and compares intended updates against observed values.
- [CSV processing](src/lib/batchCsv.ts) and [lookup and mapping](src/lib/transferCsv.ts) handle quoted cells, output limits, missing fields and formula protection. Larger transformations run in a [worker](src/lib/batch.worker.ts).
- [Test cases](tests) cover duplicate keys, malformed files, missing updates, preservation of leading zeros and retry limits.
- [Discovery](src/lib/catalog.ts) connects the homepage, navigation and [JSONL directory](https://tools.foviq.com/tools.jsonl). The site also links to four independent developer projects with their own repositories.

CSV exports cannot preserve workbook formulas or formatting. Review warnings before importing a file. The hosted service offers free CSV workflows and has plan restrictions for workbook comparisons and advanced lead cleaning. Account and sign-in requests reach the backend separately from the browser file processing.

## Contribute

Read the [contributing guide](CONTRIBUTING.md), [release notes](CHANGELOG.md) and [security reporting process](SECURITY.md). Reproduce a problem with small fictional inputs. Never include customer spreadsheets, private exports or credentials in a GitHub issue.

Original code and associated documentation are available under the [MIT License](LICENSE). Third-party packages retain their own licenses.
