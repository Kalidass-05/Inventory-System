-- ============================================================================
-- StockFlow Inventory Management System
-- File: 08_test_queries.sql
-- Purpose: Verification queries for Views, Stored Procedures, Triggers,
--          and Ledger Consistency checks.
-- Compatible with MySQL 8.0+ and MySQL Workbench
-- ============================================================================

USE stockflow_db;

-- 1. Verify Dashboard KPIs View
SELECT * FROM vw_dashboard_kpis;

-- 2. Verify Complete Inventory Summary
SELECT * FROM vw_inventory_summary ORDER BY product_id;

-- 3. Verify Low-Stock Alerts (current_quantity <= min_stock_level)
SELECT * FROM vw_low_stock_products ORDER BY current_quantity ASC;

-- 4. Verify Inventory Valuation & Stock by Category
SELECT * FROM vw_inventory_valuation;
SELECT * FROM vw_stock_by_category;

-- 5. Verify Supplier Purchase Summary & Pending Purchase Orders
SELECT * FROM vw_supplier_purchase_summary;
SELECT * FROM vw_pending_purchase_orders;

-- 6. Verify Ledger Consistency:
--    Every product's current_quantity MUST match the latest quantity_after
--    in stock_transactions (or 0 if no transactions exist), and net signed
--    sum of all transactions MUST equal current_quantity.
SELECT
  p.product_id,
  p.sku,
  p.current_quantity,
  COALESCE(SUM(
    CASE
      WHEN st.transaction_type IN ('STOCK_IN', 'PO_RECEIVE', 'OPENING_STOCK') THEN st.quantity
      WHEN st.transaction_type = 'STOCK_OUT' THEN -st.quantity
      ELSE 0
    END
  ), 0) AS ledger_net_quantity,
  (p.current_quantity = COALESCE(SUM(
    CASE
      WHEN st.transaction_type IN ('STOCK_IN', 'PO_RECEIVE', 'OPENING_STOCK') THEN st.quantity
      WHEN st.transaction_type = 'STOCK_OUT' THEN -st.quantity
      ELSE 0
    END
  ), 0)) AS is_consistent
FROM products p
LEFT JOIN stock_transactions st ON st.product_id = p.product_id
GROUP BY p.product_id, p.sku, p.current_quantity;

-- 7. Verify Stored Procedure Report Outputs
CALL sp_search_products(NULL, NULL, 0, 20, 0);
CALL sp_get_stock_history(NULL, NULL, NULL, NULL, NULL, 20, 0);
CALL sp_get_inventory_report(NULL, NULL);
CALL sp_get_stock_movement_report(NULL, NULL, NULL, NULL, NULL, NULL);
CALL sp_get_low_stock_report(NULL, NULL);

-- 8. Verify Audit Log entries created automatically by triggers
SELECT audit_id, table_name, record_id, action, changed_by, changed_at
FROM audit_log
ORDER BY audit_id DESC
LIMIT 25;

-- ============================================================================
-- NEGATIVE / INTEGRITY TESTS (Uncomment one at a time in MySQL Workbench
-- to verify triggers & constraints reject invalid operations with SQLSTATE)
-- ============================================================================
-- Test A: Direct stock update bypass attempt (Expected Error: SQLSTATE 45000)
-- UPDATE products SET current_quantity = 999 WHERE product_id = 1;

-- Test B: Direct stock_transactions insert bypass attempt (Expected Error: SQLSTATE 45000)
-- INSERT INTO stock_transactions (product_id, transaction_type, quantity, quantity_before, quantity_after, created_by)
-- VALUES (1, 'STOCK_IN', 5, 10, 15, 1);

-- Test C: Mutate immutable transaction history (Expected Error: SQLSTATE 45000)
-- UPDATE stock_transactions SET quantity = 999 WHERE transaction_id = 1;
-- DELETE FROM stock_transactions WHERE transaction_id = 1;

-- Test D: Over-issuing stock (Expected Error: SQLSTATE 45004)
-- CALL sp_stock_out(1, 999999, 'Invalid over-issue test', 'TEST-ERR', NULL, 1);

