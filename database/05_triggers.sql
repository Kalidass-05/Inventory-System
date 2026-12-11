-- ============================================================================
-- StockFlow Inventory Management System
-- File: 05_triggers.sql
-- Purpose: Database integrity triggers for:
--   1. Preventing unauthorized direct stock quantity changes (Rule 20)
--   2. Protecting stock transaction ledger immutability
--   3. Enforcing ledger math & atomic guard pairing
--   4. Recording audit_log entries without duplicates
-- Compatible with MySQL 8.0+ and MySQL Workbench
-- ============================================================================

USE stockflow_db;

DELIMITER $$

-- ============================================================================
-- 1. STOCK TRANSACTION LEDGER PROTECTION TRIGGERS
-- ============================================================================

DROP TRIGGER IF EXISTS trg_stock_transactions_before_insert$$
CREATE TRIGGER trg_stock_transactions_before_insert
BEFORE INSERT ON stock_transactions
FOR EACH ROW
BEGIN
  DECLARE v_guard_id BIGINT DEFAULT NULL;
  DECLARE v_expected_after INT;

  IF NEW.quantity <= 0 THEN
    SIGNAL SQLSTATE '45001'
      SET MESSAGE_TEXT = 'Transaction quantity must be greater than zero.';
  END IF;

  IF NEW.transaction_type IN ('STOCK_IN', 'PO_RECEIVE', 'OPENING_STOCK') THEN
    SET v_expected_after = NEW.quantity_before + NEW.quantity;
  ELSEIF NEW.transaction_type = 'STOCK_OUT' THEN
    SET v_expected_after = NEW.quantity_before - NEW.quantity;
  ELSE
    SIGNAL SQLSTATE '45001'
      SET MESSAGE_TEXT = 'Invalid stock transaction type.';
  END IF;

  IF NEW.quantity_after <> v_expected_after OR NEW.quantity_after < 0 THEN
    SIGNAL SQLSTATE '45004'
      SET MESSAGE_TEXT = 'Invalid stock ledger arithmetic or negative resulting balance.';
  END IF;

  -- Verify an active, unconsumed transactional guard created by an authorized stored procedure
  SELECT guard_id
    INTO v_guard_id
    FROM stock_operation_guard
   WHERE connection_id = CONNECTION_ID()
     AND product_id = NEW.product_id
     AND operation_type = NEW.transaction_type
     AND expected_before = NEW.quantity_before
     AND expected_after = NEW.quantity_after
     AND ledger_recorded = 0
   LIMIT 1;

  IF v_guard_id IS NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Direct inserts into stock_transactions are prohibited. Use stock stored procedures.';
  END IF;

  -- Mark ledger as recorded so the subsequent product quantity update is authorized
  UPDATE stock_operation_guard
     SET ledger_recorded = 1
   WHERE guard_id = v_guard_id;
END$$

DROP TRIGGER IF EXISTS trg_stock_transactions_before_update$$
CREATE TRIGGER trg_stock_transactions_before_update
BEFORE UPDATE ON stock_transactions
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Stock transaction history is immutable and cannot be modified.';
END$$

DROP TRIGGER IF EXISTS trg_stock_transactions_before_delete$$
CREATE TRIGGER trg_stock_transactions_before_delete
BEFORE DELETE ON stock_transactions
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Stock transaction history is immutable and cannot be deleted.';
END$$

-- ============================================================================
-- 2. PRODUCTS STOCK GUARD & AUDIT TRIGGERS
-- ============================================================================

DROP TRIGGER IF EXISTS trg_products_before_insert$$
CREATE TRIGGER trg_products_before_insert
BEFORE INSERT ON products
FOR EACH ROW
BEGIN
  IF NEW.current_quantity <> 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Direct insertion of non-zero stock quantity is prohibited. Use sp_add_product.';
  END IF;
END$$

DROP TRIGGER IF EXISTS trg_products_after_insert$$
CREATE TRIGGER trg_products_after_insert
AFTER INSERT ON products
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'products',
    NEW.product_id,
    'INSERT',
    NULL,
    JSON_OBJECT(
      'sku', NEW.sku,
      'product_name', NEW.product_name,
      'category_id', NEW.category_id,
      'supplier_id', NEW.supplier_id,
      'unit_price', NEW.unit_price,
      'current_quantity', NEW.current_quantity,
      'min_stock_level', NEW.min_stock_level
    ),
    NULL
  );
END$$

DROP TRIGGER IF EXISTS trg_products_before_update$$
CREATE TRIGGER trg_products_before_update
BEFORE UPDATE ON products
FOR EACH ROW
BEGIN
  DECLARE v_guard_id BIGINT DEFAULT NULL;

  IF NEW.current_quantity < 0 THEN
    SIGNAL SQLSTATE '45004'
      SET MESSAGE_TEXT = 'Product stock quantity cannot be negative.';
  END IF;

  IF NEW.current_quantity <> OLD.current_quantity THEN
    -- Require a matching guard whose ledger entry has already been recorded
    SELECT guard_id
      INTO v_guard_id
      FROM stock_operation_guard
     WHERE connection_id = CONNECTION_ID()
       AND product_id = NEW.product_id
       AND expected_before = OLD.current_quantity
       AND expected_after = NEW.current_quantity
       AND ledger_recorded = 1
     LIMIT 1;

    IF v_guard_id IS NULL THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Direct modification of product stock quantity is prohibited. Use sp_stock_in, sp_stock_out, or sp_receive_purchase_order.';
    END IF;
  END IF;
END$$

DROP TRIGGER IF EXISTS trg_products_after_update$$
CREATE TRIGGER trg_products_after_update
AFTER UPDATE ON products
FOR EACH ROW
BEGIN
  DECLARE v_actor_id INT DEFAULT NULL;

  IF NEW.current_quantity <> OLD.current_quantity THEN
    SELECT actor_user_id
      INTO v_actor_id
      FROM stock_operation_guard
     WHERE connection_id = CONNECTION_ID()
       AND product_id = NEW.product_id
       AND ledger_recorded = 1
     LIMIT 1;

    -- Consume the single-use guard immediately after update
    DELETE FROM stock_operation_guard
     WHERE connection_id = CONNECTION_ID()
       AND product_id = NEW.product_id;
  END IF;

  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'products',
    NEW.product_id,
    'UPDATE',
    JSON_OBJECT(
      'sku', OLD.sku,
      'product_name', OLD.product_name,
      'category_id', OLD.category_id,
      'supplier_id', OLD.supplier_id,
      'unit_price', OLD.unit_price,
      'current_quantity', OLD.current_quantity,
      'min_stock_level', OLD.min_stock_level
    ),
    JSON_OBJECT(
      'sku', NEW.sku,
      'product_name', NEW.product_name,
      'category_id', NEW.category_id,
      'supplier_id', NEW.supplier_id,
      'unit_price', NEW.unit_price,
      'current_quantity', NEW.current_quantity,
      'min_stock_level', NEW.min_stock_level
    ),
    v_actor_id
  );
END$$

DROP TRIGGER IF EXISTS trg_products_after_delete$$
CREATE TRIGGER trg_products_after_delete
AFTER DELETE ON products
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'products',
    OLD.product_id,
    'DELETE',
    JSON_OBJECT(
      'sku', OLD.sku,
      'product_name', OLD.product_name,
      'category_id', OLD.category_id,
      'supplier_id', OLD.supplier_id,
      'unit_price', OLD.unit_price,
      'current_quantity', OLD.current_quantity,
      'min_stock_level', OLD.min_stock_level
    ),
    NULL,
    NULL
  );
END$$

-- ============================================================================
-- 3. AUDIT LOG TRIGGERS FOR CATEGORIES, SUPPLIERS, AND PURCHASE ORDERS
-- ============================================================================

DROP TRIGGER IF EXISTS trg_categories_after_insert$$
CREATE TRIGGER trg_categories_after_insert
AFTER INSERT ON categories
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'categories',
    NEW.category_id,
    'INSERT',
    NULL,
    JSON_OBJECT('category_name', NEW.category_name, 'description', NEW.description),
    NULL
  );
END$$

DROP TRIGGER IF EXISTS trg_categories_after_update$$
CREATE TRIGGER trg_categories_after_update
AFTER UPDATE ON categories
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'categories',
    NEW.category_id,
    'UPDATE',
    JSON_OBJECT('category_name', OLD.category_name, 'description', OLD.description),
    JSON_OBJECT('category_name', NEW.category_name, 'description', NEW.description),
    NULL
  );
END$$

DROP TRIGGER IF EXISTS trg_categories_after_delete$$
CREATE TRIGGER trg_categories_after_delete
AFTER DELETE ON categories
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'categories',
    OLD.category_id,
    'DELETE',
    JSON_OBJECT('category_name', OLD.category_name, 'description', OLD.description),
    NULL,
    NULL
  );
END$$

DROP TRIGGER IF EXISTS trg_suppliers_after_insert$$
CREATE TRIGGER trg_suppliers_after_insert
AFTER INSERT ON suppliers
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'suppliers',
    NEW.supplier_id,
    'INSERT',
    NULL,
    JSON_OBJECT(
      'supplier_name', NEW.supplier_name,
      'contact_person', NEW.contact_person,
      'email', NEW.email,
      'phone', NEW.phone
    ),
    NULL
  );
END$$

DROP TRIGGER IF EXISTS trg_suppliers_after_update$$
CREATE TRIGGER trg_suppliers_after_update
AFTER UPDATE ON suppliers
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'suppliers',
    NEW.supplier_id,
    'UPDATE',
    JSON_OBJECT(
      'supplier_name', OLD.supplier_name,
      'contact_person', OLD.contact_person,
      'email', OLD.email,
      'phone', OLD.phone
    ),
    JSON_OBJECT(
      'supplier_name', NEW.supplier_name,
      'contact_person', NEW.contact_person,
      'email', NEW.email,
      'phone', NEW.phone
    ),
    NULL
  );
END$$

DROP TRIGGER IF EXISTS trg_suppliers_after_delete$$
CREATE TRIGGER trg_suppliers_after_delete
AFTER DELETE ON suppliers
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'suppliers',
    OLD.supplier_id,
    'DELETE',
    JSON_OBJECT(
      'supplier_name', OLD.supplier_name,
      'contact_person', OLD.contact_person,
      'email', OLD.email,
      'phone', OLD.phone
    ),
    NULL,
    NULL
  );
END$$

DROP TRIGGER IF EXISTS trg_purchase_orders_after_insert$$
CREATE TRIGGER trg_purchase_orders_after_insert
AFTER INSERT ON purchase_orders
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'purchase_orders',
    NEW.po_id,
    'INSERT',
    NULL,
    JSON_OBJECT(
      'po_number', NEW.po_number,
      'supplier_id', NEW.supplier_id,
      'status', NEW.status,
      'total_amount', NEW.total_amount
    ),
    NEW.created_by
  );
END$$

DROP TRIGGER IF EXISTS trg_purchase_orders_after_update$$
CREATE TRIGGER trg_purchase_orders_after_update
AFTER UPDATE ON purchase_orders
FOR EACH ROW
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_by)
  VALUES (
    'purchase_orders',
    NEW.po_id,
    'UPDATE',
    JSON_OBJECT(
      'po_number', OLD.po_number,
      'supplier_id', OLD.supplier_id,
      'status', OLD.status,
      'total_amount', OLD.total_amount
    ),
    JSON_OBJECT(
      'po_number', NEW.po_number,
      'supplier_id', NEW.supplier_id,
      'status', NEW.status,
      'total_amount', NEW.total_amount
    ),
    NEW.created_by
  );
END$$

DELIMITER ;

