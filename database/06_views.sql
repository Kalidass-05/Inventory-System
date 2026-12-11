-- ============================================================================
-- StockFlow Inventory Management System
-- File: 06_views.sql
-- Purpose: Analytical and reporting SQL views using JOINs, GROUP BY, SUM,
--          COUNT, HAVING, and aggregate expressions
-- Compatible with MySQL 8.0+ and MySQL Workbench
-- ============================================================================

USE stockflow_db;

-- 1. Complete Inventory Summary
CREATE OR REPLACE VIEW vw_inventory_summary AS
SELECT
  p.product_id,
  p.sku,
  p.product_name,
  p.description,
  p.image_url,
  p.category_id,
  c.category_name,
  p.supplier_id,
  s.supplier_name,
  p.unit_price,
  p.current_quantity,
  p.min_stock_level,
  CAST(p.current_quantity * p.unit_price AS DECIMAL(14, 2)) AS stock_value,
  CASE
    WHEN p.current_quantity = 0 THEN 'OUT_OF_STOCK'
    WHEN p.current_quantity <= p.min_stock_level THEN 'LOW_STOCK'
    ELSE 'IN_STOCK'
  END AS stock_status,
  p.created_at,
  p.updated_at
FROM products p
JOIN categories c ON c.category_id = p.category_id
JOIN suppliers s ON s.supplier_id = p.supplier_id;

-- 2. Low-Stock Products Alert View (Rule 15: current_quantity <= min_stock_level)
CREATE OR REPLACE VIEW vw_low_stock_products AS
SELECT
  p.product_id,
  p.sku,
  p.product_name,
  p.category_id,
  c.category_name,
  p.supplier_id,
  s.supplier_name,
  s.contact_person AS supplier_contact,
  s.email AS supplier_email,
  s.phone AS supplier_phone,
  p.unit_price,
  p.current_quantity,
  p.min_stock_level,
  GREATEST(p.min_stock_level - p.current_quantity, 0) AS shortage_quantity,
  GREATEST((p.min_stock_level * 2) - p.current_quantity, p.min_stock_level, 1) AS suggested_reorder_qty,
  CAST(
    GREATEST((p.min_stock_level * 2) - p.current_quantity, p.min_stock_level, 1) * p.unit_price
    AS DECIMAL(14, 2)
  ) AS estimated_reorder_cost,
  CASE
    WHEN p.current_quantity = 0 THEN 'OUT_OF_STOCK'
    ELSE 'LOW_STOCK'
  END AS stock_status,
  p.updated_at
FROM products p
JOIN categories c ON c.category_id = p.category_id
JOIN suppliers s ON s.supplier_id = p.supplier_id
WHERE p.current_quantity <= p.min_stock_level;

-- 3. Inventory Valuation by Category
CREATE OR REPLACE VIEW vw_inventory_valuation AS
SELECT
  c.category_id,
  c.category_name,
  COUNT(p.product_id) AS product_count,
  COALESCE(SUM(p.current_quantity), 0) AS total_units,
  CAST(COALESCE(AVG(p.unit_price), 0.00) AS DECIMAL(12, 2)) AS average_unit_price,
  CAST(COALESCE(SUM(p.current_quantity * p.unit_price), 0.00) AS DECIMAL(14, 2)) AS total_valuation,
  SUM(CASE WHEN p.current_quantity <= p.min_stock_level THEN 1 ELSE 0 END) AS low_stock_count
FROM categories c
LEFT JOIN products p ON p.category_id = c.category_id
GROUP BY c.category_id, c.category_name
HAVING COUNT(p.product_id) >= 0;

-- 4. Stock Movement Ledger View
CREATE OR REPLACE VIEW vw_stock_movement AS
SELECT
  st.transaction_id,
  st.product_id,
  p.sku,
  p.product_name,
  p.category_id,
  c.category_name,
  st.transaction_type,
  st.quantity,
  st.quantity_before,
  st.quantity_after,
  st.supplier_id,
  s.supplier_name,
  st.po_id,
  po.po_number,
  st.po_item_id,
  st.reference_number,
  st.reason,
  st.notes,
  st.transaction_date,
  st.created_by,
  u.username AS created_by_username,
  u.full_name AS created_by_name
FROM stock_transactions st
JOIN products p ON p.product_id = st.product_id
JOIN categories c ON c.category_id = p.category_id
LEFT JOIN suppliers s ON s.supplier_id = st.supplier_id
LEFT JOIN purchase_orders po ON po.po_id = st.po_id
JOIN users u ON u.user_id = st.created_by;

-- 5. Supplier Purchase Summary View
CREATE OR REPLACE VIEW vw_supplier_purchase_summary AS
SELECT
  s.supplier_id,
  s.supplier_name,
  s.contact_person,
  s.email,
  s.phone,
  s.address,
  s.created_at,
  s.updated_at,
  COUNT(DISTINCT po.po_id) AS total_orders,
  SUM(CASE WHEN po.status IN ('PENDING', 'PARTIALLY_RECEIVED') THEN 1 ELSE 0 END) AS open_orders,
  SUM(CASE WHEN po.status = 'RECEIVED' THEN 1 ELSE 0 END) AS received_orders,
  SUM(CASE WHEN po.status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_orders,
  CAST(COALESCE(SUM(CASE WHEN po.status <> 'CANCELLED' THEN po.total_amount ELSE 0 END), 0.00) AS DECIMAL(14, 2)) AS total_spend,
  MAX(po.order_date) AS last_order_date
FROM suppliers s
LEFT JOIN purchase_orders po ON po.supplier_id = s.supplier_id
GROUP BY
  s.supplier_id,
  s.supplier_name,
  s.contact_person,
  s.email,
  s.phone,
  s.address,
  s.created_at,
  s.updated_at;

-- 6. Pending & Partially Received Purchase Orders View
CREATE OR REPLACE VIEW vw_pending_purchase_orders AS
SELECT
  po.po_id,
  po.po_number,
  po.supplier_id,
  s.supplier_name,
  po.status,
  po.order_date,
  po.expected_date,
  po.total_amount,
  po.notes,
  po.created_by,
  u.full_name AS created_by_name,
  COUNT(poi.po_item_id) AS item_count,
  COALESCE(SUM(poi.ordered_quantity), 0) AS total_ordered_qty,
  COALESCE(SUM(poi.received_quantity), 0) AS total_received_qty,
  COALESCE(SUM(poi.ordered_quantity - poi.received_quantity), 0) AS total_remaining_qty,
  po.created_at,
  po.updated_at
FROM purchase_orders po
JOIN suppliers s ON s.supplier_id = po.supplier_id
JOIN users u ON u.user_id = po.created_by
LEFT JOIN purchase_order_items poi ON poi.po_id = po.po_id
WHERE po.status IN ('PENDING', 'PARTIALLY_RECEIVED')
GROUP BY
  po.po_id,
  po.po_number,
  po.supplier_id,
  s.supplier_name,
  po.status,
  po.order_date,
  po.expected_date,
  po.total_amount,
  po.notes,
  po.created_by,
  u.full_name,
  po.created_at,
  po.updated_at
HAVING COUNT(poi.po_item_id) > 0;

-- 7. Dashboard KPIs View
CREATE OR REPLACE VIEW vw_dashboard_kpis AS
SELECT
  (SELECT COUNT(*) FROM products) AS total_products,
  (SELECT COALESCE(SUM(current_quantity), 0) FROM products) AS total_stock_units,
  (SELECT CAST(COALESCE(SUM(current_quantity * unit_price), 0.00) AS DECIMAL(14, 2)) FROM products) AS inventory_value,
  (SELECT COUNT(*) FROM products WHERE current_quantity <= min_stock_level) AS low_stock_products,
  (SELECT COUNT(*) FROM products WHERE current_quantity = 0) AS out_of_stock_products,
  (SELECT COUNT(*) FROM suppliers) AS total_suppliers,
  (SELECT COUNT(*) FROM categories) AS total_categories,
  (SELECT COUNT(*) FROM purchase_orders WHERE status IN ('PENDING', 'PARTIALLY_RECEIVED')) AS pending_purchase_orders;

-- 8. Stock by Category View (for Dashboard & Reports Charts)
CREATE OR REPLACE VIEW vw_stock_by_category AS
SELECT
  c.category_id,
  c.category_name,
  COUNT(p.product_id) AS product_count,
  COALESCE(SUM(p.current_quantity), 0) AS total_units,
  CAST(COALESCE(SUM(p.current_quantity * p.unit_price), 0.00) AS DECIMAL(14, 2)) AS inventory_value,
  SUM(CASE WHEN p.current_quantity <= p.min_stock_level THEN 1 ELSE 0 END) AS low_stock_count
FROM categories c
LEFT JOIN products p ON p.category_id = c.category_id
GROUP BY c.category_id, c.category_name
ORDER BY total_units DESC, c.category_name ASC;

