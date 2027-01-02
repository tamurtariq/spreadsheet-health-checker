---
title: "Why a left join turns four rows into six"
description: "Count duplicate matches before joining CSV files. Use a four-row example to test a second key, preserve unmatched records and verify the result."
pubDate: 2027-01-01
updatedDate: 2027-01-02
author: "FOVIQ Tools"
heroImage: "/share/join.png"
tags: ["csv", "left join", "duplicate keys"]
---

# Why does a left join add rows?

A left join returns one row for every matching pair. If one order matches two prices, the order appears twice. A left row with no match still contributes one row with empty fields. To predict the result, multiply each key’s left count by its right count, using one when the right count is zero. Then add the results.

[Download the order and price example](/examples/lookup.zip) or open the [CSV Join Checker](/csv-join-checker). The ZIP includes two input files, instructions and the expected result of a single-key lookup. The join forecast below uses those same inputs.

## Four order lines and three prices

The orders file has four records. The product file lists SKU 001 at 12 in East and 14 in West, plus SKU 002 at 18 in West. It has no price for SKU 003.

| Order record | SKU | Store | Units |
| --- | --- | --- | --- |
| 1 | 001 | East | 2 |
| 2 | 002 | West | 4 |
| 3 | 003 | East | 1 |
| 4 | 001 | West | 3 |

When you join on SKU alone, both 001 orders find both stores. The East order gets a West price as well as its own. Summing units after the join would report 15 instead of the original 10.

<img src="/share/two-key-join.svg" width="1000" height="690" style="display:block;width:100%;height:auto" alt="For SKU 001 each of two orders matches two prices. Using Store removes the two cross-store matches." />

[Watch the 39-second demonstration](https://youtu.be/otb7VRypbCo) or [open the printable diagram](/share/two-key-join.svg).

| SKU | Orders | Prices | Left join rows |
| --- | ---: | ---: | ---: |
| 001 | 2 | 2 | 4 |
| 002 | 1 | 1 | 1 |
| 003 | 1 | 0 | 1 |
| **Total** | **4** | **3** | **6** |

## How do I reproduce this in Excel Power Query?

1. Import both CSVs with SKU set to Text before any automatic number conversion. Check that the orders contain 10 units.
2. From orders, choose Merge Queries as New. Select products as the second table. Select SKU on each side and use Left Outer. Expand only Price. Count the rows **after** expanding. You should see six rows totaling 15 units.
3. Start from the original orders again. In each table, select SKU, then hold Ctrl and select Store. The key numbers should be in the same order on both sides. Expand Price again.
4. Confirm four rows totaling 10 units. Filter Price for null. SKU 003 needs investigation before anyone reports revenue.

For a second way to check the arithmetic, use the [practice worksheet and answer key](https://github.com/tamurtariq/spreadsheet-health-checker/blob/master/docs/csv-lab.md).

## How do I keep one row per order?

1. Unzip the example. Select orders.csv as the source and products.csv as the lookup in [CSV Lookup](/csv-lookup). Keep both SKU fields as text.
2. Match on SKU and add Price. The tool keeps four rows. It leaves the two ambiguous prices and the missing price blank. Compare this download to expected.csv.
3. Add Store as the second key on both sides. The prices in source order are now 12, 18, blank and 14. Check that the units still sum to 10 and that record 3 still needs a price.

## Is removing duplicates safe?

Only when you know why the keys repeat. Deleting either 001 price here loses a valid store. If the rows represent partial shipments, [compare totals by order and item](/csv-reconciliation). If they represent price versions, decide which effective date applies before joining.

For code-based checks, the [pandas merge reference](https://pandas.pydata.org/docs/reference/api/pandas.merge.html) describes validating a many-to-one relationship. In either workflow, verify the expected match count as well as the output row count. A mistaken key can still produce exactly four rows.

[See all reproducible CSV examples](/csv-examples)
