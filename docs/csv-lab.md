# Can four orders really add up to fifteen units?

A five-minute CSV exercise for analysts, instructors and CRM operators. All records are fictional. The worksheet, diagram and examples are available under the [project license](../LICENSE).

[Print the two-page lab (PDF)](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/FOVIQ-Join-Lab.pdf) · [See how the total jumps from 10 to 15 units](https://www.youtube.com/shorts/CvCeE1a32GI)

[Download the two input files](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/lookup.zip) · [Watch the demonstration](https://youtu.be/otb7VRypbCo) · [Open the join checker](https://tools.foviq.com/csv-join-checker)

If the site is unreachable, [download the standalone ZIP](https://github.com/tamurtariq/spreadsheet-health-checker/releases/latest/download/foviq-csv-offline.zip) from GitHub, extract it and open index.html. Under **Preview a left join**, load orders.csv on the left and products.csv on the right. Use the files below for this exercise. The built-in join example uses a different dataset.

## Predict the result

Keep SKU as text to preserve leading zeros. Count the orders and add Units before merging. Which prices could apply to the East order for 001 if you ignore the store?

**orders.csv**

```csv
SKU,Store,Units
001,East,2
002,West,4
003,East,1
001,West,3
```

**products.csv**

```csv
SKU,Store,Price
001,East,12
001,West,14
002,West,18
```

1. Predict the left join row count using SKU alone. Check your prediction using **Check join**.
2. Set Store as the second key on both sides and run it again.
3. Explain which record still needs attention. Would a correct row count alone prove that every price is correct?

In Power Query, start from the original orders for each merge. Choose Left Outer and expand Price before counting rows. For the second merge, Ctrl-select SKU and Store in that order in both tables.

## Answer key

![Two dashed cross-store matches disappear when Store joins SKU as a second key.](../public/share/two-key-join.svg)

| Join keys | Order rows after expansion | Units | Orders lacking a price |
| --- | ---: | ---: | ---: |
| SKU | 6 | 15 | 1 |
| SKU and Store | 4 | 10 | 1 |

Two orders for 001 each match two prices on SKU alone. The extra copies contribute 2 + 3 = 5 additional units. One order for 002 matches once. The order for 003 stays in the output with a missing price. Investigate it before computing revenue. The expected.csv in the download shows the separate single-key **lookup** behavior, which holds ambiguous matches instead of multiplying rows.

### What if the row count and total both pass?

[Read the SQLite case study and test strategy](join-contract.md)

Run the [read-only SQL exercise](join-regression.sql) in SQLite. It includes a third attempt. Someone groups prices by SKU and chooses the highest price to prevent duplicate matches. That gives four rows, ten units and the same one missing match. All three checks pass. The East order for 001 now gets the West price of 14 instead of 12.

| Method | Rows | Units | Unmatched | Rows with the wrong price |
| --- | ---: | ---: | ---: | ---: |
| SKU | 6 | 15 | 1 | 2 |
| Highest price per SKU | 4 | 10 | 1 | 1 |
| SKU and Store | 4 | 10 | 1 | 0 |

The expected price for each order was specified separately. The SQL compares each result with that small answer key using SQLite’s null-safe `IS NOT` operator. An expected missing price still counts as unmatched. The wrong-price count is a separate test.

For a real pipeline, check uniqueness on the full lookup key before expanding, verify each order ID appears once afterward and keep a few known orders from different stores as regression cases. Record the count of unmatched keys separately. A correct total can hide a bad assignment.

Run `python3 scripts/check-join-lab.py` from the repository to check the SQL results and the examples on this page.

### Cross-check with Python

Run this in the extracted folder with Python 3. It uses only the standard library.

```python
import csv
from pathlib import Path

def rows(name):
    with Path(name).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))

orders = rows("orders.csv")
prices = rows("products.csv")
for keys in [("SKU",), ("SKU", "Store")]:
    matches = [sum(all(p[k] == o[k] for k in keys) for p in prices) for o in orders]
    expanded = [max(1, m) for m in matches]
    units = sum(int(o["Units"]) * count for o, count in zip(orders, expanded))
    print(keys, sum(expanded), units, matches.count(0))
```

## Before the next CRM import

- [ ] Confirm the receiving system's required fields and exact header rules. Keep IDs as text.
- [ ] Check for missing values before mapping fields. In the [mapping exercise](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/mapper.zip), mark Email required. Kim needs an email. Do not invent one.
- [ ] Verify key uniqueness across every row. In the [weekly exercise](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/template.zip), require Owner and choose ID as unique. Hold both records for 002 and the blank owner on 003. Only 001 and 004 pass.
- [ ] Save the rules in the [template validator](https://tools.foviq.com/csv-template-validator). Try a fresh file with reordered columns. Confirm the passing rows follow template order.
- [ ] Check that every replacement ID exists in the destination. Keep unresolved relationships out of the import.
- [ ] Save the original export and approved changes. Compare them by ID to a new export after the import using the [three-file exercise](https://github.com/tamurtariq/spreadsheet-health-checker/releases/download/v0.11.2/csv-import-review.zip).

If you reproduce this lab, [report a discrepancy](https://github.com/tamurtariq/spreadsheet-health-checker/issues) with the step, software version and observed counts. Use only these fictional records. Never attach client data.
