---
title: "How to compare two Excel files when rows move"
description: "Match rows by ID when a spreadsheet has been sorted. See when cell comparison works better and how to catch unexpected changes after an import."
pubDate: 2026-09-15
updatedDate: 2027-01-01
tags: ["excel", "csv", "import-review"]
author: "FOVIQ Tools"
heroImage: "/share/import.png"
---

# How to compare two Excel files when rows move

If someone sorted the rows, match records by a stable ID first. Comparing cell B2 in each version only makes sense when B2 still belongs to the same record. For a workbook with a fixed layout, compare cells and formulas directly.

## Did the import make the right changes?

[Download the three source CSVs and expected report](/examples/csv-import-review.zip). The example contains three records, two approved field changes, one missed update and one unexpected edit.

Start with a copy of each workbook. Save the relevant sheets as UTF-8 CSV files with the same headers. Keep IDs as text so that `001` stays distinct from `1`. Open the [CSV import checker](/diff) and select **Try an example** to reproduce this case.

| ID | Before | Approved region | After | Result |
| --- | --- | --- | --- | --- |
| 001 | Ada, East | West | Ada, West | Target matched |
| 002 | Sam, East | North | Samuel, East | Missed region and unexpected name |
| 003 | Lin, West | No update | Lin, West | Unchanged |

In the second export, Lin moved to the top. Matching by ID avoids reporting that move as an edit. A two-file comparison shows the name change, but it cannot tell that Sam's region should have changed. Supply the third file to test both expectations.

```csv
ID,Region
001,West
002,North
```

Only include columns you want to update. A blank region in the approved file means the target is blank. If two invoices share a customer ID, choose an invoice ID instead. If no column is unique, resolve that ambiguity before comparing.

If several rows share an ID, [check why joining the files could multiply rows](/blog/left-join-duplicate-rows). When the destination uses different headers, [map the CSV to its template](/blog/map-csv-import-template) before importing.

## Did a formula change even though the number stayed the same?

In a workbook, try replacing `=5+5` with `=2*5`. Both cells display 10. A CSV export loses the formulas. Keep the original Excel files and use a cell comparison that reads formulas, such as [Microsoft Spreadsheet Compare](https://support.microsoft.com/en-gb/excel/compare-two-versions-of-a-workbook-by-using-spreadsheet-compare) on supported installations, or the Pro and Team workbook option on [FOVIQ Tools](/diff).

Compare matching sheet names and coordinates. A renamed sheet can look like a removal and an addition. Use version history to identify the editor. Review hidden rows, formatting, macros and permissions separately.
