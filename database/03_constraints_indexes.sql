-- ============================================================================
-- StockFlow Inventory Management System
-- File: 03_constraints_indexes.sql
-- Purpose: Safely and repeatably apply unique constraints, foreign keys,
--          check constraints, and indexes (idempotent on re-runs).
-- Compatible with MySQL 8.0+ and MySQL Workbench
-- ============================================================================

USE stockflow_db;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_add_constraint_if_missing$$
CREATE PROCEDURE sp_add_constraint_if_missing(
  IN p_table_name VARCHAR(64),
  IN p_constraint_name VARCHAR(64),
  IN p_alter_sql TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = DATABASE()
      AND table_name = p_table_name
      AND constraint_name = p_constraint_name
  ) THEN
    SET @ddl = p_alter_sql;
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DROP PROCEDURE IF EXISTS sp_add_index_if_missing$$
CREATE PROCEDURE sp_add_index_if_missing(
  IN p_table_name VARCHAR(64),
  IN p_index_name VARCHAR(64),
  IN p_alter_sql TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.statistics
    WHERE table_schema = DATABASE()
      AND table_name = p_table_name
      AND index_name = p_index_name
  ) THEN
    SET @ddl = p_alter_sql;
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

-- USERS constraints & indexes
CALL sp_add_constraint_if_missing('users', 'uq_users_username', 'ALTER TABLE users ADD CONSTRAINT uq_users_username UNIQUE (username)');
CALL sp_add_constraint_if_missing('users', 'uq_users_email', 'ALTER TABLE users ADD CONSTRAINT uq_users_email UNIQUE (email)');
CALL sp_add_constraint_if_missing('users', 'chk_users_active', 'ALTER TABLE users ADD CONSTRAINT chk_users_active CHECK (is_active IN (0, 1))');
CALL sp_add_index_if_missing('users', 'idx_users_role', 'ALTER TABLE users ADD INDEX idx_users_role (role)');

-- CATEGORIES constraints
CALL sp_add_constraint_if_missing('categories', 'uq_categories_name', 'ALTER TABLE categories ADD CONSTRAINT uq_categories_name UNIQUE (category_name)');

-- SUPPLIERS constraints & indexes
CALL sp_add_constraint_if_missing('suppliers', 'uq_suppliers_name', 'ALTER TABLE suppliers ADD CONSTRAINT uq_suppliers_name UNIQUE (supplier_name)');
CALL sp_add_constraint_if_missing('suppliers', 'uq_suppliers_email', 'ALTER TABLE suppliers ADD CONSTRAINT uq_suppliers_email UNIQUE (email)');
CALL sp_add_index_if_missing('suppliers', 'idx_suppliers_contact', 'ALTER TABLE suppliers ADD INDEX idx_suppliers_contact (contact_person)');

-- PRODUCTS constraints & indexes
CALL sp_add_constraint_if_missing('products', 'uq_products_sku', 'ALTER TABLE products ADD CONSTRAINT uq_products_sku UNIQUE (sku)');
CALL sp_add_constraint_if_missing('products', 'fk_products_category', 'ALTER TABLE products ADD CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('products', 'fk_products_supplier', 'ALTER TABLE products ADD CONSTRAINT fk_products_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('products', 'chk_products_unit_price', 'ALTER TABLE products ADD CONSTRAINT chk_products_unit_price CHECK (unit_price >= 0)');
CALL sp_add_constraint_if_missing('products', 'chk_products_current_qty', 'ALTER TABLE products ADD CONSTRAINT chk_products_current_qty CHECK (current_quantity >= 0)');
CALL sp_add_constraint_if_missing('products', 'chk_products_min_stock', 'ALTER TABLE products ADD CONSTRAINT chk_products_min_stock CHECK (min_stock_level >= 0)');
CALL sp_add_index_if_missing('products', 'idx_products_name', 'ALTER TABLE products ADD INDEX idx_products_name (product_name)');
CALL sp_add_index_if_missing('products', 'idx_products_category', 'ALTER TABLE products ADD INDEX idx_products_category (category_id)');
CALL sp_add_index_if_missing('products', 'idx_products_supplier', 'ALTER TABLE products ADD INDEX idx_products_supplier (supplier_id)');
CALL sp_add_index_if_missing('products', 'idx_products_stock_alert', 'ALTER TABLE products ADD INDEX idx_products_stock_alert (current_quantity, min_stock_level)');

-- PURCHASE_ORDERS constraints & indexes
CALL sp_add_constraint_if_missing('purchase_orders', 'uq_po_number', 'ALTER TABLE purchase_orders ADD CONSTRAINT uq_po_number UNIQUE (po_number)');
CALL sp_add_constraint_if_missing('purchase_orders', 'fk_po_supplier', 'ALTER TABLE purchase_orders ADD CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('purchase_orders', 'fk_po_created_by', 'ALTER TABLE purchase_orders ADD CONSTRAINT fk_po_created_by FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('purchase_orders', 'chk_po_total_amount', 'ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_total_amount CHECK (total_amount >= 0)');
CALL sp_add_constraint_if_missing('purchase_orders', 'chk_po_dates', 'ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_dates CHECK (expected_date IS NULL OR expected_date >= order_date)');
CALL sp_add_index_if_missing('purchase_orders', 'idx_po_supplier', 'ALTER TABLE purchase_orders ADD INDEX idx_po_supplier (supplier_id)');
CALL sp_add_index_if_missing('purchase_orders', 'idx_po_status', 'ALTER TABLE purchase_orders ADD INDEX idx_po_status (status)');
CALL sp_add_index_if_missing('purchase_orders', 'idx_po_order_date', 'ALTER TABLE purchase_orders ADD INDEX idx_po_order_date (order_date)');

-- PURCHASE_ORDER_ITEMS constraints & indexes
CALL sp_add_constraint_if_missing('purchase_order_items', 'uq_poi_po_product', 'ALTER TABLE purchase_order_items ADD CONSTRAINT uq_poi_po_product UNIQUE (po_id, product_id)');
CALL sp_add_constraint_if_missing('purchase_order_items', 'fk_poi_po', 'ALTER TABLE purchase_order_items ADD CONSTRAINT fk_poi_po FOREIGN KEY (po_id) REFERENCES purchase_orders(po_id) ON DELETE CASCADE ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('purchase_order_items', 'fk_poi_product', 'ALTER TABLE purchase_order_items ADD CONSTRAINT fk_poi_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('purchase_order_items', 'chk_poi_ordered_qty', 'ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_ordered_qty CHECK (ordered_quantity > 0)');
CALL sp_add_constraint_if_missing('purchase_order_items', 'chk_poi_received_qty', 'ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_received_qty CHECK (received_quantity >= 0 AND received_quantity <= ordered_quantity)');
CALL sp_add_constraint_if_missing('purchase_order_items', 'chk_poi_unit_cost', 'ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_unit_cost CHECK (unit_cost >= 0)');
CALL sp_add_index_if_missing('purchase_order_items', 'idx_poi_po', 'ALTER TABLE purchase_order_items ADD INDEX idx_poi_po (po_id)');
CALL sp_add_index_if_missing('purchase_order_items', 'idx_poi_product', 'ALTER TABLE purchase_order_items ADD INDEX idx_poi_product (product_id)');

-- STOCK_TRANSACTIONS constraints & indexes
CALL sp_add_constraint_if_missing('stock_transactions', 'fk_st_product', 'ALTER TABLE stock_transactions ADD CONSTRAINT fk_st_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('stock_transactions', 'fk_st_supplier', 'ALTER TABLE stock_transactions ADD CONSTRAINT fk_st_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('stock_transactions', 'fk_st_po', 'ALTER TABLE stock_transactions ADD CONSTRAINT fk_st_po FOREIGN KEY (po_id) REFERENCES purchase_orders(po_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('stock_transactions', 'fk_st_po_item', 'ALTER TABLE stock_transactions ADD CONSTRAINT fk_st_po_item FOREIGN KEY (po_item_id) REFERENCES purchase_order_items(po_item_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('stock_transactions', 'fk_st_created_by', 'ALTER TABLE stock_transactions ADD CONSTRAINT fk_st_created_by FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('stock_transactions', 'chk_st_quantity', 'ALTER TABLE stock_transactions ADD CONSTRAINT chk_st_quantity CHECK (quantity > 0)');
CALL sp_add_constraint_if_missing('stock_transactions', 'chk_st_qty_before', 'ALTER TABLE stock_transactions ADD CONSTRAINT chk_st_qty_before CHECK (quantity_before >= 0)');
CALL sp_add_constraint_if_missing('stock_transactions', 'chk_st_qty_after', 'ALTER TABLE stock_transactions ADD CONSTRAINT chk_st_qty_after CHECK (quantity_after >= 0)');
CALL sp_add_index_if_missing('stock_transactions', 'idx_st_product_date', 'ALTER TABLE stock_transactions ADD INDEX idx_st_product_date (product_id, transaction_date)');
CALL sp_add_index_if_missing('stock_transactions', 'idx_st_type_date', 'ALTER TABLE stock_transactions ADD INDEX idx_st_type_date (transaction_type, transaction_date)');
CALL sp_add_index_if_missing('stock_transactions', 'idx_st_supplier', 'ALTER TABLE stock_transactions ADD INDEX idx_st_supplier (supplier_id)');
CALL sp_add_index_if_missing('stock_transactions', 'idx_st_po', 'ALTER TABLE stock_transactions ADD INDEX idx_st_po (po_id)');
CALL sp_add_index_if_missing('stock_transactions', 'idx_st_date', 'ALTER TABLE stock_transactions ADD INDEX idx_st_date (transaction_date)');

-- AUDIT_LOG constraints & indexes
CALL sp_add_constraint_if_missing('audit_log', 'fk_audit_changed_by', 'ALTER TABLE audit_log ADD CONSTRAINT fk_audit_changed_by FOREIGN KEY (changed_by) REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE');
CALL sp_add_index_if_missing('audit_log', 'idx_audit_table_record', 'ALTER TABLE audit_log ADD INDEX idx_audit_table_record (table_name, record_id)');
CALL sp_add_index_if_missing('audit_log', 'idx_audit_changed_at', 'ALTER TABLE audit_log ADD INDEX idx_audit_changed_at (changed_at)');

-- STOCK_OPERATION_GUARD constraints & indexes
CALL sp_add_constraint_if_missing('stock_operation_guard', 'uq_guard_conn_product', 'ALTER TABLE stock_operation_guard ADD CONSTRAINT uq_guard_conn_product UNIQUE (connection_id, product_id)');
CALL sp_add_constraint_if_missing('stock_operation_guard', 'fk_guard_product', 'ALTER TABLE stock_operation_guard ADD CONSTRAINT fk_guard_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE ON UPDATE CASCADE');
CALL sp_add_constraint_if_missing('stock_operation_guard', 'fk_guard_actor', 'ALTER TABLE stock_operation_guard ADD CONSTRAINT fk_guard_actor FOREIGN KEY (actor_user_id) REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE');

-- Clean up helper procedures
DROP PROCEDURE IF EXISTS sp_add_constraint_if_missing;
DROP PROCEDURE IF EXISTS sp_add_index_if_missing;
