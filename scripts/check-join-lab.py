"""Verify the public lab against SQLite and the two examples in the worksheet."""
import csv
import io
import sqlite3
from pathlib import Path

docs = Path(__file__).resolve().parents[1] / "docs"
sql = (docs / "join-regression.sql").read_text(encoding="utf-8")
lab = (docs / "csv-lab.md").read_text(encoding="utf-8")
blocks = lab.split("```csv\n")[1:3]
orders, prices = [
    list(csv.DictReader(io.StringIO(b.split("```")[0]))) for b in blocks
]
expected = {
    "sku": (6, 15, 1, 2),
    "sku_store": (4, 10, 1, 0),
    "max_per_sku": (4, 10, 1, 1),
}
with sqlite3.connect(":memory:") as db:
    results = {method: tuple(row) for method, *row in db.execute(sql)}
    # Compare the SQL fixture to the printed exercise, preserving leading zeros.
    fixtures = sql.split("expanded AS (")[0].rstrip().removesuffix(",")
    for name, rows in (("orders", orders), ("prices", prices)):
        actual = db.execute(fixtures + " SELECT * FROM " + name).fetchall()
        values = [tuple(map(str, row[-3:])) for row in actual]
        if values != [tuple(row.values()) for row in rows]:
            raise ValueError(f"{name} drifted from the worksheet")
if results != expected:
    raise ValueError(results)
print(results)
