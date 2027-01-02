# A left join can pass three checks and still assign the wrong price

Suppose a daily sales pipeline checks its output row count, total units and number of orders without a matching price. All three checks pass. Can a store still get another store’s price?

Yes. A common repair for duplicate lookup keys can introduce this exact error. This small SQLite experiment shows which test catches it.

## Reproduce it

Run [join-regression.sql](join-regression.sql) in an empty SQLite session, or run `sqlite3 :memory: < docs/join-regression.sql` from the repository root in a POSIX shell. The query uses fictional rows and writes no tables.

| Order | SKU | Store | Units | Expected unit price |
| --- | --- | --- | ---: | ---: |
| 1 | 001 | East | 2 | 12 |
| 2 | 002 | West | 4 | 18 |
| 3 | 003 | East | 1 | missing |
| 4 | 001 | West | 3 | 14 |

The lookup has three rows. East sells 001 for 12. West sells 001 for 14 and 002 for 18. There is no entry for 003. The expected values above form a separate answer key.

## Three implementations

Joining on SKU alone matches each order for 001 twice. The extra two rows contribute two and three units. The ten units become fifteen.

One tempting fix forces one row per SKU before joining.

```sql
SELECT sku, MAX(price) AS price
FROM prices
GROUP BY sku;
```

Now each order matches at most once. But for the East order this rule chooses 14, the West price. Two units at the wrong price overstate the priced subtotal by four. Order 3 still lacks a price, so a complete sales total remains unknown.

| Join | Rows | Units | Unmatched orders | Rows with a wrong price |
| --- | ---: | ---: | ---: | ---: |
| SKU alone | 6 | 15 | 1 | 2 |
| Highest price per SKU | 4 | 10 | 1 | 1 |
| SKU and store | 4 | 10 | 1 | 0 |

## Separate the checks

1. **Uniqueness.** Group the lookup by the intended key and flag groups with more than one row. Check null keys separately. In this exercise the price depends on both SKU and store.
2. **Preservation.** Compare the set of output order IDs with the input and check the count per ID. One lost order can offset one extra copy.
3. **Coverage.** Count unmatched keys using a non-null lookup identifier. A matched record can itself have a missing price.
4. **Correctness.** Keep a few independently priced transactions in a regression fixture. Include a shared SKU, different prices and an unmatched order. Compare the output with the expected price for each order. SQLite's `IS NOT` treats two missing values as equal for this comparison.

The fourth check catches the faulty repair. Change East's expected price in the fixture to 14 and run the query again. The previously correct join now fails the price check. That is why the answer key needs a source independent of the transformation.

This example assumes a single price per store and SKU. If prices vary over time, include the order timestamp and test for overlapping effective dates. If the business actually specifies the highest price across all stores, that is a different rule and needs a different answer key.

The [automated check](../scripts/check-join-lab.py) compares the SQL inputs with the [CSV exercise](csv-lab.md) and checks all three result sets. It runs with the Python standard library. The four cases demonstrate a failure mode and give no estimate of its frequency in production.
