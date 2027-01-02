-- Run in SQLite. All records are fictional. No tables are created or modified.
WITH
orders(id, sku, store, units) AS (
  VALUES (1, '001', 'East', 2), (2, '002', 'West', 4),
         (3, '003', 'East', 1), (4, '001', 'West', 3)
),
prices(sku, store, price) AS (
  VALUES ('001', 'East', 12), ('001', 'West', 14), ('002', 'West', 18)
),
expanded AS (
  SELECT 'sku' AS method, o.*, p.sku AS matched_sku, p.price
  FROM orders o LEFT JOIN prices p ON p.sku = o.sku
  UNION ALL
  SELECT 'sku_store', o.*, p.sku, p.price
  FROM orders o LEFT JOIN prices p ON p.sku = o.sku AND p.store = o.store
  UNION ALL
  -- A plausible but incorrect attempt to force one price per product.
  SELECT 'max_per_sku', o.*, p.sku, p.price
  FROM orders o LEFT JOIN (
    SELECT sku, MAX(price) AS price FROM prices GROUP BY sku
  ) p ON p.sku = o.sku
),
-- Independently specified expected results, including the unpriced order.
expected(id, price) AS (VALUES (1, 12), (2, 18), (3, NULL), (4, 14))
SELECT method, COUNT(*) AS output_rows, SUM(units) AS units,
       COUNT(*) - COUNT(matched_sku) AS unmatched,
       SUM(CASE WHEN x.price IS NOT e.price THEN 1 ELSE 0 END) AS wrong_prices
FROM expanded x JOIN expected e ON x.id = e.id
GROUP BY method ORDER BY method;
