-- ============================================================================
-- StockFlow Inventory Management System
-- File: 04_stored_procedures.sql
-- Purpose: Stored procedures for Products, Categories, Suppliers, Stock,
--          Purchase Orders, and Reports.
-- Compatible with MySQL 8.0+ and MySQL Workbench
--
-- SQLSTATE Convention:
--   45001 = Input validation error (maps to HTTP 400)
--   45002 = Resource not found (maps to HTTP 404)
--   45003 = Duplicate / uniqueness conflict (maps to HTTP 409)
--   45004 = Business rule violation (maps to HTTP 422)
-- ============================================================================

USE stockflow_db;

DELIMITER $$

-- ============================================================================
-- CATEGORY PROCEDURES
-- ============================================================================

DROP PROCEDURE IF EXISTS sp_get_categories$$
CREATE PROCEDURE sp_get_categories()
BEGIN
  SELECT
    c.category_id,
    c.category_name,
    c.description,
    c.created_at,
    COUNT(p.product_id) AS product_count,
    COALESCE(SUM(p.current_quantity), 0) AS total_units
  FROM categories c
  LEFT JOIN products p ON p.category_id = c.category_id
  GROUP BY c.category_id, c.category_name, c.description, c.created_at
  ORDER BY c.category_name ASC;
END$$

DROP PROCEDURE IF EXISTS sp_add_category$$
CREATE PROCEDURE sp_add_category(
  IN p_category_name VARCHAR(100),
  IN p_description VARCHAR(500)
)
BEGIN
  DECLARE v_clean_name VARCHAR(100);
  DECLARE v_new_id INT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_clean_name = TRIM(p_category_name);
  IF v_clean_name IS NULL OR v_clean_name = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Category name is required.';
  END IF;

  IF EXISTS (SELECT 1 FROM categories WHERE LOWER(category_name) = LOWER(v_clean_name)) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'A category with this name already exists.';
  END IF;

  START TRANSACTION;
  INSERT INTO categories (category_name, description)
  VALUES (v_clean_name, NULLIF(TRIM(p_description), ''));
  SET v_new_id = LAST_INSERT_ID();
  COMMIT;

  SELECT category_id, category_name, description, created_at
  FROM categories
  WHERE category_id = v_new_id;
END$$

DROP PROCEDURE IF EXISTS sp_update_category$$
CREATE PROCEDURE sp_update_category(
  IN p_category_id INT,
  IN p_category_name VARCHAR(100),
  IN p_description VARCHAR(500)
)
BEGIN
  DECLARE v_clean_name VARCHAR(100);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM categories WHERE category_id = p_category_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Category not found.';
  END IF;

  SET v_clean_name = TRIM(p_category_name);
  IF v_clean_name IS NULL OR v_clean_name = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Category name is required.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM categories
    WHERE LOWER(category_name) = LOWER(v_clean_name) AND category_id <> p_category_id
  ) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'Another category with this name already exists.';
  END IF;

  START TRANSACTION;
  UPDATE categories
     SET category_name = v_clean_name,
         description = NULLIF(TRIM(p_description), '')
   WHERE category_id = p_category_id;
  COMMIT;

  SELECT category_id, category_name, description, created_at
  FROM categories
  WHERE category_id = p_category_id;
END$$

DROP PROCEDURE IF EXISTS sp_delete_category$$
CREATE PROCEDURE sp_delete_category(
  IN p_category_id INT
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM categories WHERE category_id = p_category_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Category not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM products WHERE category_id = p_category_id) THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cannot delete category while products are assigned to it.';
  END IF;

  START TRANSACTION;
  DELETE FROM categories WHERE category_id = p_category_id;
  COMMIT;

  SELECT p_category_id AS deleted_category_id;
END$$

-- ============================================================================
-- PRODUCT PROCEDURES
-- ============================================================================

DROP PROCEDURE IF EXISTS sp_add_product$$
CREATE PROCEDURE sp_add_product(
  IN p_sku VARCHAR(64),
  IN p_product_name VARCHAR(180),
  IN p_description TEXT,
  IN p_image_url VARCHAR(500),
  IN p_category_id INT,
  IN p_supplier_id INT,
  IN p_unit_price DECIMAL(12, 2),
  IN p_opening_stock INT,
  IN p_min_stock_level INT,
  IN p_user_id INT
)
BEGIN
  DECLARE v_clean_sku VARCHAR(64);
  DECLARE v_clean_name VARCHAR(180);
  DECLARE v_product_id INT;
  DECLARE v_conn_id BIGINT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_clean_sku = UPPER(TRIM(p_sku));
  SET v_clean_name = TRIM(p_product_name);

  IF v_clean_sku IS NULL OR v_clean_sku = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'SKU is required.';
  END IF;

  IF v_clean_name IS NULL OR v_clean_name = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Product name is required.';
  END IF;

  IF p_unit_price IS NULL OR p_unit_price < 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Unit price must be zero or greater.';
  END IF;

  IF p_opening_stock IS NULL OR p_opening_stock < 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Opening stock cannot be negative.';
  END IF;

  IF p_min_stock_level IS NULL OR p_min_stock_level < 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Minimum stock level cannot be negative.';
  END IF;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM categories WHERE category_id = p_category_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Selected category does not exist.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Selected supplier does not exist.';
  END IF;

  IF EXISTS (SELECT 1 FROM products WHERE sku = v_clean_sku) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'A product with this SKU already exists.';
  END IF;

  START TRANSACTION;

  -- Initialize product with 0 stock; trigger enforces zero-initialization so
  -- every unit of inventory is backed by a stock_transactions ledger entry.
  INSERT INTO products (
    sku, product_name, description, image_url, category_id, supplier_id,
    unit_price, current_quantity, min_stock_level
  ) VALUES (
    v_clean_sku, v_clean_name, NULLIF(TRIM(p_description), ''), NULLIF(TRIM(p_image_url), ''),
    p_category_id, p_supplier_id, p_unit_price, 0, p_min_stock_level
  );

  SET v_product_id = LAST_INSERT_ID();

  IF p_opening_stock > 0 THEN
    SET v_conn_id = CONNECTION_ID();

    INSERT INTO stock_operation_guard (
      connection_id, product_id, operation_type, expected_before, expected_after, ledger_recorded, actor_user_id
    ) VALUES (
      v_conn_id, v_product_id, 'OPENING_STOCK', 0, p_opening_stock, 0, p_user_id
    );

    INSERT INTO stock_transactions (
      product_id, transaction_type, quantity, quantity_before, quantity_after,
      supplier_id, reference_number, reason, notes, created_by
    ) VALUES (
      v_product_id, 'OPENING_STOCK', p_opening_stock, 0, p_opening_stock,
      p_supplier_id, CONCAT('OPEN-', v_clean_sku), 'Initial opening stock', 'Product created with opening stock', p_user_id
    );

    UPDATE products
       SET current_quantity = p_opening_stock
     WHERE product_id = v_product_id;
  END IF;

  COMMIT;

  SELECT * FROM vw_inventory_summary WHERE product_id = v_product_id;
END$$

DROP PROCEDURE IF EXISTS sp_update_product$$
CREATE PROCEDURE sp_update_product(
  IN p_product_id INT,
  IN p_sku VARCHAR(64),
  IN p_product_name VARCHAR(180),
  IN p_description TEXT,
  IN p_image_url VARCHAR(500),
  IN p_category_id INT,
  IN p_supplier_id INT,
  IN p_unit_price DECIMAL(12, 2),
  IN p_min_stock_level INT,
  IN p_user_id INT
)
BEGIN
  DECLARE v_clean_sku VARCHAR(64);
  DECLARE v_clean_name VARCHAR(180);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM products WHERE product_id = p_product_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Product not found.';
  END IF;

  SET v_clean_sku = UPPER(TRIM(p_sku));
  SET v_clean_name = TRIM(p_product_name);

  IF v_clean_sku IS NULL OR v_clean_sku = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'SKU is required.';
  END IF;

  IF v_clean_name IS NULL OR v_clean_name = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Product name is required.';
  END IF;

  IF p_unit_price IS NULL OR p_unit_price < 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Unit price must be zero or greater.';
  END IF;

  IF p_min_stock_level IS NULL OR p_min_stock_level < 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Minimum stock level cannot be negative.';
  END IF;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM categories WHERE category_id = p_category_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Selected category does not exist.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Selected supplier does not exist.';
  END IF;

  IF EXISTS (SELECT 1 FROM products WHERE sku = v_clean_sku AND product_id <> p_product_id) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'Another product already uses this SKU.';
  END IF;

  START TRANSACTION;

  UPDATE products
     SET sku = v_clean_sku,
         product_name = v_clean_name,
         description = NULLIF(TRIM(p_description), ''),
         image_url = NULLIF(TRIM(p_image_url), ''),
         category_id = p_category_id,
         supplier_id = p_supplier_id,
         unit_price = p_unit_price,
         min_stock_level = p_min_stock_level
   WHERE product_id = p_product_id;

  COMMIT;

  SELECT * FROM vw_inventory_summary WHERE product_id = p_product_id;
END$$

DROP PROCEDURE IF EXISTS sp_delete_product$$
CREATE PROCEDURE sp_delete_product(
  IN p_product_id INT,
  IN p_user_id INT
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM products WHERE product_id = p_product_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Product not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM stock_transactions WHERE product_id = p_product_id) THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cannot delete product because stock transaction history depends on it.';
  END IF;

  IF EXISTS (SELECT 1 FROM purchase_order_items WHERE product_id = p_product_id) THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cannot delete product because purchase order items depend on it.';
  END IF;

  START TRANSACTION;
  DELETE FROM products WHERE product_id = p_product_id;
  COMMIT;

  SELECT p_product_id AS deleted_product_id;
END$$

DROP PROCEDURE IF EXISTS sp_get_product$$
CREATE PROCEDURE sp_get_product(
  IN p_product_id INT
)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM products WHERE product_id = p_product_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Product not found.';
  END IF;

  SELECT * FROM vw_inventory_summary WHERE product_id = p_product_id;
END$$

DROP PROCEDURE IF EXISTS sp_search_products$$
CREATE PROCEDURE sp_search_products(
  IN p_search VARCHAR(180),
  IN p_category_id INT,
  IN p_low_stock_only TINYINT(1),
  IN p_limit INT,
  IN p_offset INT
)
BEGIN
  DECLARE v_search VARCHAR(200);
  DECLARE v_limit INT;
  DECLARE v_offset INT;

  SET v_search = NULLIF(TRIM(p_search), '');
  SET v_limit = IF(p_limit IS NULL OR p_limit <= 0, 20, LEAST(p_limit, 200));
  SET v_offset = IF(p_offset IS NULL OR p_offset < 0, 0, p_offset);

  SELECT COUNT(*) AS total_count
  FROM vw_inventory_summary v
  WHERE (v_search IS NULL OR v.sku LIKE CONCAT('%', v_search, '%') OR v.product_name LIKE CONCAT('%', v_search, '%'))
    AND (p_category_id IS NULL OR v.category_id = p_category_id)
    AND (p_low_stock_only IS NULL OR p_low_stock_only = 0 OR v.current_quantity <= v.min_stock_level);

  SELECT *
  FROM vw_inventory_summary v
  WHERE (v_search IS NULL OR v.sku LIKE CONCAT('%', v_search, '%') OR v.product_name LIKE CONCAT('%', v_search, '%'))
    AND (p_category_id IS NULL OR v.category_id = p_category_id)
    AND (p_low_stock_only IS NULL OR p_low_stock_only = 0 OR v.current_quantity <= v.min_stock_level)
  ORDER BY v.updated_at DESC, v.product_id DESC
  LIMIT v_limit OFFSET v_offset;
END$$

-- ============================================================================
-- SUPPLIER PROCEDURES
-- ============================================================================

DROP PROCEDURE IF EXISTS sp_add_supplier$$
CREATE PROCEDURE sp_add_supplier(
  IN p_supplier_name VARCHAR(150),
  IN p_contact_person VARCHAR(120),
  IN p_email VARCHAR(150),
  IN p_phone VARCHAR(30),
  IN p_address VARCHAR(500)
)
BEGIN
  DECLARE v_name VARCHAR(150);
  DECLARE v_email VARCHAR(150);
  DECLARE v_supplier_id INT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_name = TRIM(p_supplier_name);
  SET v_email = LOWER(TRIM(p_email));

  IF v_name IS NULL OR v_name = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier name is required.';
  END IF;

  IF p_contact_person IS NULL OR TRIM(p_contact_person) = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Contact person is required.';
  END IF;

  IF v_email IS NULL OR v_email = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier email is required.';
  END IF;

  IF p_phone IS NULL OR TRIM(p_phone) = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier phone is required.';
  END IF;

  IF p_address IS NULL OR TRIM(p_address) = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier address is required.';
  END IF;

  IF EXISTS (SELECT 1 FROM suppliers WHERE LOWER(supplier_name) = LOWER(v_name)) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'A supplier with this name already exists.';
  END IF;

  IF EXISTS (SELECT 1 FROM suppliers WHERE LOWER(email) = v_email) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'A supplier with this email already exists.';
  END IF;

  START TRANSACTION;

  INSERT INTO suppliers (supplier_name, contact_person, email, phone, address)
  VALUES (v_name, TRIM(p_contact_person), v_email, TRIM(p_phone), TRIM(p_address));

  SET v_supplier_id = LAST_INSERT_ID();
  COMMIT;

  SELECT * FROM suppliers WHERE supplier_id = v_supplier_id;
END$$

DROP PROCEDURE IF EXISTS sp_update_supplier$$
CREATE PROCEDURE sp_update_supplier(
  IN p_supplier_id INT,
  IN p_supplier_name VARCHAR(150),
  IN p_contact_person VARCHAR(120),
  IN p_email VARCHAR(150),
  IN p_phone VARCHAR(30),
  IN p_address VARCHAR(500)
)
BEGIN
  DECLARE v_name VARCHAR(150);
  DECLARE v_email VARCHAR(150);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Supplier not found.';
  END IF;

  SET v_name = TRIM(p_supplier_name);
  SET v_email = LOWER(TRIM(p_email));

  IF v_name IS NULL OR v_name = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier name is required.';
  END IF;

  IF p_contact_person IS NULL OR TRIM(p_contact_person) = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Contact person is required.';
  END IF;

  IF v_email IS NULL OR v_email = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier email is required.';
  END IF;

  IF p_phone IS NULL OR TRIM(p_phone) = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier phone is required.';
  END IF;

  IF p_address IS NULL OR TRIM(p_address) = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Supplier address is required.';
  END IF;

  IF EXISTS (SELECT 1 FROM suppliers WHERE LOWER(supplier_name) = LOWER(v_name) AND supplier_id <> p_supplier_id) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'Another supplier already uses this name.';
  END IF;

  IF EXISTS (SELECT 1 FROM suppliers WHERE LOWER(email) = v_email AND supplier_id <> p_supplier_id) THEN
    SIGNAL SQLSTATE '45003' SET MESSAGE_TEXT = 'Another supplier already uses this email.';
  END IF;

  START TRANSACTION;

  UPDATE suppliers
     SET supplier_name = v_name,
         contact_person = TRIM(p_contact_person),
         email = v_email,
         phone = TRIM(p_phone),
         address = TRIM(p_address)
   WHERE supplier_id = p_supplier_id;

  COMMIT;

  SELECT * FROM suppliers WHERE supplier_id = p_supplier_id;
END$$

DROP PROCEDURE IF EXISTS sp_delete_supplier$$
CREATE PROCEDURE sp_delete_supplier(
  IN p_supplier_id INT
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Supplier not found.';
  END IF;

  IF EXISTS (SELECT 1 FROM purchase_orders WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cannot delete supplier because existing purchase orders depend on it.';
  END IF;

  IF EXISTS (SELECT 1 FROM products WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cannot delete supplier because existing products are linked to it.';
  END IF;

  IF EXISTS (SELECT 1 FROM stock_transactions WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cannot delete supplier because stock transaction history references it.';
  END IF;

  START TRANSACTION;
  DELETE FROM suppliers WHERE supplier_id = p_supplier_id;
  COMMIT;

  SELECT p_supplier_id AS deleted_supplier_id;
END$$

DROP PROCEDURE IF EXISTS sp_get_suppliers$$
CREATE PROCEDURE sp_get_suppliers(
  IN p_search VARCHAR(150)
)
BEGIN
  DECLARE v_search VARCHAR(160);
  SET v_search = NULLIF(TRIM(p_search), '');

  SELECT *
  FROM vw_supplier_purchase_summary s
  WHERE v_search IS NULL
     OR s.supplier_name LIKE CONCAT('%', v_search, '%')
     OR s.contact_person LIKE CONCAT('%', v_search, '%')
     OR s.email LIKE CONCAT('%', v_search, '%')
     OR s.phone LIKE CONCAT('%', v_search, '%')
  ORDER BY s.supplier_name ASC;
END$$

-- ============================================================================
-- STOCK MOVEMENT PROCEDURES
-- ============================================================================

DROP PROCEDURE IF EXISTS sp_stock_in$$
CREATE PROCEDURE sp_stock_in(
  IN p_product_id INT,
  IN p_quantity INT,
  IN p_supplier_id INT,
  IN p_reference_number VARCHAR(100),
  IN p_notes TEXT,
  IN p_user_id INT
)
BEGIN
  DECLARE v_qty_before INT;
  DECLARE v_qty_after INT;
  DECLARE v_default_supplier_id INT;
  DECLARE v_effective_supplier_id INT;
  DECLARE v_conn_id BIGINT;
  DECLARE v_tx_id BIGINT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Stock In quantity must be greater than zero.';
  END IF;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  START TRANSACTION;

  SET v_qty_before = NULL;
  SELECT current_quantity, supplier_id
    INTO v_qty_before, v_default_supplier_id
    FROM products
   WHERE product_id = p_product_id
   FOR UPDATE;

  IF v_qty_before IS NULL THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Product not found.';
  END IF;

  SET v_effective_supplier_id = COALESCE(p_supplier_id, v_default_supplier_id);
  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = v_effective_supplier_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Supplier not found.';
  END IF;

  SET v_qty_after = v_qty_before + p_quantity;
  SET v_conn_id = CONNECTION_ID();

  DELETE FROM stock_operation_guard
   WHERE connection_id = v_conn_id AND product_id = p_product_id;

  INSERT INTO stock_operation_guard (
    connection_id, product_id, operation_type, expected_before, expected_after, ledger_recorded, actor_user_id
  ) VALUES (
    v_conn_id, p_product_id, 'STOCK_IN', v_qty_before, v_qty_after, 0, p_user_id
  );

  INSERT INTO stock_transactions (
    product_id, transaction_type, quantity, quantity_before, quantity_after,
    supplier_id, reference_number, reason, notes, created_by
  ) VALUES (
    p_product_id, 'STOCK_IN', p_quantity, v_qty_before, v_qty_after,
    v_effective_supplier_id, NULLIF(TRIM(p_reference_number), ''), 'Direct stock receipt', NULLIF(TRIM(p_notes), ''), p_user_id
  );

  SET v_tx_id = LAST_INSERT_ID();

  UPDATE products
     SET current_quantity = v_qty_after
   WHERE product_id = p_product_id;

  COMMIT;

  SELECT * FROM vw_stock_movement WHERE transaction_id = v_tx_id;
END$$

DROP PROCEDURE IF EXISTS sp_stock_out$$
CREATE PROCEDURE sp_stock_out(
  IN p_product_id INT,
  IN p_quantity INT,
  IN p_reason VARCHAR(255),
  IN p_reference_number VARCHAR(100),
  IN p_notes TEXT,
  IN p_user_id INT
)
BEGIN
  DECLARE v_qty_before INT;
  DECLARE v_qty_after INT;
  DECLARE v_conn_id BIGINT;
  DECLARE v_tx_id BIGINT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Stock Out quantity must be greater than zero.';
  END IF;

  IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'A reason for Stock Out is required.';
  END IF;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  START TRANSACTION;

  -- Row-level lock prevents concurrent overselling (Rule 17)
  SET v_qty_before = NULL;
  SELECT current_quantity
    INTO v_qty_before
    FROM products
   WHERE product_id = p_product_id
   FOR UPDATE;

  IF v_qty_before IS NULL THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Product not found.';
  END IF;

  -- Enforce non-negative stock and reject over-issuance (Rules 1, 5)
  IF p_quantity > v_qty_before THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Insufficient stock available for requested Stock Out quantity.';
  END IF;

  SET v_qty_after = v_qty_before - p_quantity;
  SET v_conn_id = CONNECTION_ID();

  DELETE FROM stock_operation_guard
   WHERE connection_id = v_conn_id AND product_id = p_product_id;

  INSERT INTO stock_operation_guard (
    connection_id, product_id, operation_type, expected_before, expected_after, ledger_recorded, actor_user_id
  ) VALUES (
    v_conn_id, p_product_id, 'STOCK_OUT', v_qty_before, v_qty_after, 0, p_user_id
  );

  INSERT INTO stock_transactions (
    product_id, transaction_type, quantity, quantity_before, quantity_after,
    reference_number, reason, notes, created_by
  ) VALUES (
    p_product_id, 'STOCK_OUT', p_quantity, v_qty_before, v_qty_after,
    NULLIF(TRIM(p_reference_number), ''), TRIM(p_reason), NULLIF(TRIM(p_notes), ''), p_user_id
  );

  SET v_tx_id = LAST_INSERT_ID();

  UPDATE products
     SET current_quantity = v_qty_after
   WHERE product_id = p_product_id;

  COMMIT;

  SELECT * FROM vw_stock_movement WHERE transaction_id = v_tx_id;
END$$

DROP PROCEDURE IF EXISTS sp_get_stock_history$$
CREATE PROCEDURE sp_get_stock_history(
  IN p_product_id INT,
  IN p_transaction_type VARCHAR(20),
  IN p_supplier_id INT,
  IN p_start_date DATE,
  IN p_end_date DATE,
  IN p_limit INT,
  IN p_offset INT
)
BEGIN
  DECLARE v_limit INT;
  DECLARE v_offset INT;
  DECLARE v_type VARCHAR(20);

  SET v_limit = IF(p_limit IS NULL OR p_limit <= 0, 50, LEAST(p_limit, 500));
  SET v_offset = IF(p_offset IS NULL OR p_offset < 0, 0, p_offset);
  SET v_type = NULLIF(TRIM(p_transaction_type), '');

  SELECT COUNT(*) AS total_count
  FROM vw_stock_movement m
  WHERE (p_product_id IS NULL OR m.product_id = p_product_id)
    AND (v_type IS NULL OR m.transaction_type = v_type)
    AND (p_supplier_id IS NULL OR m.supplier_id = p_supplier_id)
    AND (p_start_date IS NULL OR DATE(m.transaction_date) >= p_start_date)
    AND (p_end_date IS NULL OR DATE(m.transaction_date) <= p_end_date);

  SELECT *
  FROM vw_stock_movement m
  WHERE (p_product_id IS NULL OR m.product_id = p_product_id)
    AND (v_type IS NULL OR m.transaction_type = v_type)
    AND (p_supplier_id IS NULL OR m.supplier_id = p_supplier_id)
    AND (p_start_date IS NULL OR DATE(m.transaction_date) >= p_start_date)
    AND (p_end_date IS NULL OR DATE(m.transaction_date) <= p_end_date)
  ORDER BY m.transaction_date DESC, m.transaction_id DESC
  LIMIT v_limit OFFSET v_offset;
END$$

-- ============================================================================
-- PURCHASE ORDER PROCEDURES
-- ============================================================================

DROP PROCEDURE IF EXISTS sp_create_purchase_order$$
CREATE PROCEDURE sp_create_purchase_order(
  IN p_supplier_id INT,
  IN p_order_date DATE,
  IN p_expected_date DATE,
  IN p_notes TEXT,
  IN p_items JSON,
  IN p_user_id INT
)
BEGIN
  DECLARE v_po_id INT;
  DECLARE v_po_number VARCHAR(40);
  DECLARE v_next_seq INT;
  DECLARE v_total_amount DECIMAL(14, 2);
  DECLARE v_item_count INT;
  DECLARE v_distinct_products INT;
  DECLARE v_invalid_items INT;
  DECLARE v_missing_products INT;
  DECLARE v_eff_order_date DATE;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  SET v_eff_order_date = COALESCE(p_order_date, CURDATE());

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Supplier not found.';
  END IF;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  IF p_expected_date IS NOT NULL AND p_expected_date < v_eff_order_date THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Expected delivery date cannot be earlier than order date.';
  END IF;

  IF p_items IS NULL OR JSON_TYPE(p_items) <> 'ARRAY' OR JSON_LENGTH(p_items) = 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Purchase order must contain at least one item.';
  END IF;

  SELECT
    COUNT(*),
    COUNT(DISTINCT jt.product_id),
    SUM(CASE WHEN jt.product_id IS NULL OR jt.ordered_quantity IS NULL OR jt.ordered_quantity <= 0 OR jt.unit_cost IS NULL OR jt.unit_cost < 0 THEN 1 ELSE 0 END),
    SUM(CASE WHEN p.product_id IS NULL THEN 1 ELSE 0 END),
    COALESCE(SUM(CAST(jt.ordered_quantity * jt.unit_cost AS DECIMAL(14, 2))), 0.00)
  INTO v_item_count, v_distinct_products, v_invalid_items, v_missing_products, v_total_amount
  FROM JSON_TABLE(
    p_items,
    '$[*]' COLUMNS (
      product_id INT PATH '$.product_id',
      ordered_quantity INT PATH '$.ordered_quantity',
      unit_cost DECIMAL(12, 2) PATH '$.unit_cost'
    )
  ) AS jt
  LEFT JOIN products p ON p.product_id = jt.product_id;

  IF v_item_count = 0 OR v_invalid_items > 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'All purchase order items must have valid product_id, ordered_quantity > 0, and unit_cost >= 0.';
  END IF;

  IF v_missing_products > 0 THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'One or more products in the purchase order do not exist.';
  END IF;

  IF v_distinct_products <> v_item_count THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Duplicate products are not allowed in the same purchase order.';
  END IF;

  START TRANSACTION;

  SET v_next_seq = NULL;
  SELECT po_id INTO v_next_seq FROM purchase_orders ORDER BY po_id DESC LIMIT 1 FOR UPDATE;
  SET v_next_seq = COALESCE(v_next_seq, 0) + 1;
  SET v_po_number = CONCAT('PO-', DATE_FORMAT(v_eff_order_date, '%Y%m%d'), '-', LPAD(v_next_seq, 5, '0'));

  INSERT INTO purchase_orders (
    po_number, supplier_id, status, order_date, expected_date, total_amount, notes, created_by
  ) VALUES (
    v_po_number, p_supplier_id, 'PENDING', v_eff_order_date, p_expected_date, v_total_amount, NULLIF(TRIM(p_notes), ''), p_user_id
  );

  SET v_po_id = LAST_INSERT_ID();

  INSERT INTO purchase_order_items (po_id, product_id, ordered_quantity, received_quantity, unit_cost)
  SELECT v_po_id, jt.product_id, jt.ordered_quantity, 0, jt.unit_cost
  FROM JSON_TABLE(
    p_items,
    '$[*]' COLUMNS (
      product_id INT PATH '$.product_id',
      ordered_quantity INT PATH '$.ordered_quantity',
      unit_cost DECIMAL(12, 2) PATH '$.unit_cost'
    )
  ) AS jt;

  COMMIT;

  SELECT po.*, s.supplier_name, u.full_name AS created_by_name
  FROM purchase_orders po
  JOIN suppliers s ON s.supplier_id = po.supplier_id
  JOIN users u ON u.user_id = po.created_by
  WHERE po.po_id = v_po_id;

  SELECT
    poi.*,
    (poi.ordered_quantity - poi.received_quantity) AS remaining_quantity,
    p.sku,
    p.product_name,
    p.current_quantity
  FROM purchase_order_items poi
  JOIN products p ON p.product_id = poi.product_id
  WHERE poi.po_id = v_po_id
  ORDER BY poi.po_item_id ASC;
END$$

DROP PROCEDURE IF EXISTS sp_update_purchase_order$$
CREATE PROCEDURE sp_update_purchase_order(
  IN p_po_id INT,
  IN p_supplier_id INT,
  IN p_order_date DATE,
  IN p_expected_date DATE,
  IN p_notes TEXT,
  IN p_items JSON,
  IN p_user_id INT
)
BEGIN
  DECLARE v_status VARCHAR(30);
  DECLARE v_eff_order_date DATE;
  DECLARE v_total_amount DECIMAL(14, 2);
  DECLARE v_item_count INT;
  DECLARE v_distinct_products INT;
  DECLARE v_invalid_items INT;
  DECLARE v_missing_products INT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_id = p_supplier_id) THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Supplier not found.';
  END IF;

  IF p_items IS NULL OR JSON_TYPE(p_items) <> 'ARRAY' OR JSON_LENGTH(p_items) = 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Purchase order must contain at least one item.';
  END IF;

  START TRANSACTION;

  SELECT status, COALESCE(p_order_date, order_date)
    INTO v_status, v_eff_order_date
    FROM purchase_orders
   WHERE po_id = p_po_id
   FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Purchase order not found.';
  END IF;

  IF v_status <> 'PENDING' THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Only PENDING purchase orders can be edited.';
  END IF;

  IF p_expected_date IS NOT NULL AND p_expected_date < v_eff_order_date THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Expected delivery date cannot be earlier than order date.';
  END IF;

  SELECT
    COUNT(*),
    COUNT(DISTINCT jt.product_id),
    SUM(CASE WHEN jt.product_id IS NULL OR jt.ordered_quantity IS NULL OR jt.ordered_quantity <= 0 OR jt.unit_cost IS NULL OR jt.unit_cost < 0 THEN 1 ELSE 0 END),
    SUM(CASE WHEN p.product_id IS NULL THEN 1 ELSE 0 END),
    COALESCE(SUM(CAST(jt.ordered_quantity * jt.unit_cost AS DECIMAL(14, 2))), 0.00)
  INTO v_item_count, v_distinct_products, v_invalid_items, v_missing_products, v_total_amount
  FROM JSON_TABLE(
    p_items,
    '$[*]' COLUMNS (
      product_id INT PATH '$.product_id',
      ordered_quantity INT PATH '$.ordered_quantity',
      unit_cost DECIMAL(12, 2) PATH '$.unit_cost'
    )
  ) AS jt
  LEFT JOIN products p ON p.product_id = jt.product_id;

  IF v_item_count = 0 OR v_invalid_items > 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'All purchase order items must have valid product_id, ordered_quantity > 0, and unit_cost >= 0.';
  END IF;

  IF v_missing_products > 0 THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'One or more products in the purchase order do not exist.';
  END IF;

  IF v_distinct_products <> v_item_count THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Duplicate products are not allowed in the same purchase order.';
  END IF;

  DELETE FROM purchase_order_items WHERE po_id = p_po_id;

  INSERT INTO purchase_order_items (po_id, product_id, ordered_quantity, received_quantity, unit_cost)
  SELECT p_po_id, jt.product_id, jt.ordered_quantity, 0, jt.unit_cost
  FROM JSON_TABLE(
    p_items,
    '$[*]' COLUMNS (
      product_id INT PATH '$.product_id',
      ordered_quantity INT PATH '$.ordered_quantity',
      unit_cost DECIMAL(12, 2) PATH '$.unit_cost'
    )
  ) AS jt;

  UPDATE purchase_orders
     SET supplier_id = p_supplier_id,
         order_date = v_eff_order_date,
         expected_date = p_expected_date,
         total_amount = v_total_amount,
         notes = NULLIF(TRIM(p_notes), '')
   WHERE po_id = p_po_id;

  COMMIT;

  SELECT po.*, s.supplier_name, u.full_name AS created_by_name
  FROM purchase_orders po
  JOIN suppliers s ON s.supplier_id = po.supplier_id
  JOIN users u ON u.user_id = po.created_by
  WHERE po.po_id = p_po_id;

  SELECT
    poi.*,
    (poi.ordered_quantity - poi.received_quantity) AS remaining_quantity,
    p.sku,
    p.product_name,
    p.current_quantity
  FROM purchase_order_items poi
  JOIN products p ON p.product_id = poi.product_id
  WHERE poi.po_id = p_po_id
  ORDER BY poi.po_item_id ASC;
END$$

DROP PROCEDURE IF EXISTS sp_receive_purchase_order$$
CREATE PROCEDURE sp_receive_purchase_order(
  IN p_po_id INT,
  IN p_items JSON,
  IN p_reference_number VARCHAR(100),
  IN p_notes TEXT,
  IN p_user_id INT
)
BEGIN
  DECLARE v_status VARCHAR(30);
  DECLARE v_supplier_id INT;
  DECLARE v_po_number VARCHAR(40);
  DECLARE v_item_count INT;
  DECLARE v_distinct_items INT;
  DECLARE v_invalid_items INT;
  DECLARE v_done INT DEFAULT 0;
  DECLARE v_po_item_id INT;
  DECLARE v_recv_qty INT;
  DECLARE v_product_id INT;
  DECLARE v_ordered_qty INT;
  DECLARE v_received_qty INT;
  DECLARE v_qty_before INT;
  DECLARE v_qty_after INT;
  DECLARE v_remaining_total INT;
  DECLARE v_new_status VARCHAR(30);
  DECLARE v_conn_id BIGINT;
  DECLARE v_ref VARCHAR(100);

  DECLARE cur_items CURSOR FOR
    SELECT jt.po_item_id, jt.receive_quantity
    FROM JSON_TABLE(
      p_items,
      '$[*]' COLUMNS (
        po_item_id INT PATH '$.po_item_id',
        receive_quantity INT PATH '$.receive_quantity'
      )
    ) AS jt;

  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  IF p_items IS NULL OR JSON_TYPE(p_items) <> 'ARRAY' OR JSON_LENGTH(p_items) = 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'At least one item with a receive quantity is required.';
  END IF;

  SELECT
    COUNT(*),
    COUNT(DISTINCT jt.po_item_id),
    SUM(CASE WHEN jt.po_item_id IS NULL OR jt.receive_quantity IS NULL OR jt.receive_quantity <= 0 THEN 1 ELSE 0 END)
  INTO v_item_count, v_distinct_items, v_invalid_items
  FROM JSON_TABLE(
    p_items,
    '$[*]' COLUMNS (
      po_item_id INT PATH '$.po_item_id',
      receive_quantity INT PATH '$.receive_quantity'
    )
  ) AS jt;

  IF v_item_count = 0 OR v_invalid_items > 0 THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Every received item must specify a valid po_item_id and receive_quantity > 0.';
  END IF;

  IF v_distinct_items <> v_item_count THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Duplicate purchase order item entries are not allowed in a single receive request.';
  END IF;

  SET v_conn_id = CONNECTION_ID();

  START TRANSACTION;

  SELECT status, supplier_id, po_number
    INTO v_status, v_supplier_id, v_po_number
    FROM purchase_orders
   WHERE po_id = p_po_id
   FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Purchase order not found.';
  END IF;

  IF v_status = 'CANCELLED' THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cancelled purchase orders cannot be received.';
  END IF;

  IF v_status = 'RECEIVED' THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'This purchase order has already been fully received.';
  END IF;

  SET v_ref = COALESCE(NULLIF(TRIM(p_reference_number), ''), v_po_number);

  OPEN cur_items;
  read_loop: LOOP
    FETCH cur_items INTO v_po_item_id, v_recv_qty;
    IF v_done = 1 THEN
      LEAVE read_loop;
    END IF;

    SET v_product_id = NULL;
    SELECT product_id, ordered_quantity, received_quantity
      INTO v_product_id, v_ordered_qty, v_received_qty
      FROM purchase_order_items
     WHERE po_item_id = v_po_item_id AND po_id = p_po_id
     FOR UPDATE;

    IF v_product_id IS NULL THEN
      SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Purchase order item does not belong to this purchase order.';
    END IF;

    IF (v_received_qty + v_recv_qty) > v_ordered_qty THEN
      SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Received quantity exceeds remaining ordered quantity for an item.';
    END IF;

    SELECT current_quantity
      INTO v_qty_before
      FROM products
     WHERE product_id = v_product_id
     FOR UPDATE;

    SET v_qty_after = v_qty_before + v_recv_qty;

    DELETE FROM stock_operation_guard
     WHERE connection_id = v_conn_id AND product_id = v_product_id;

    INSERT INTO stock_operation_guard (
      connection_id, product_id, operation_type, expected_before, expected_after, ledger_recorded, actor_user_id
    ) VALUES (
      v_conn_id, v_product_id, 'PO_RECEIVE', v_qty_before, v_qty_after, 0, p_user_id
    );

    INSERT INTO stock_transactions (
      product_id, transaction_type, quantity, quantity_before, quantity_after,
      supplier_id, po_id, po_item_id, reference_number, reason, notes, created_by
    ) VALUES (
      v_product_id, 'PO_RECEIVE', v_recv_qty, v_qty_before, v_qty_after,
      v_supplier_id, p_po_id, v_po_item_id, v_ref,
      CONCAT('Purchase order receipt: ', v_po_number),
      NULLIF(TRIM(p_notes), ''), p_user_id
    );

    UPDATE products
       SET current_quantity = v_qty_after
     WHERE product_id = v_product_id;

    UPDATE purchase_order_items
       SET received_quantity = v_received_qty + v_recv_qty
     WHERE po_item_id = v_po_item_id;

    SET v_done = 0;
  END LOOP;
  CLOSE cur_items;

  SELECT COALESCE(SUM(ordered_quantity - received_quantity), 0)
    INTO v_remaining_total
    FROM purchase_order_items
   WHERE po_id = p_po_id;

  SET v_new_status = IF(v_remaining_total = 0, 'RECEIVED', 'PARTIALLY_RECEIVED');

  UPDATE purchase_orders
     SET status = v_new_status
   WHERE po_id = p_po_id;

  COMMIT;

  SELECT po.*, s.supplier_name, u.full_name AS created_by_name
  FROM purchase_orders po
  JOIN suppliers s ON s.supplier_id = po.supplier_id
  JOIN users u ON u.user_id = po.created_by
  WHERE po.po_id = p_po_id;

  SELECT
    poi.*,
    (poi.ordered_quantity - poi.received_quantity) AS remaining_quantity,
    p.sku,
    p.product_name,
    p.current_quantity
  FROM purchase_order_items poi
  JOIN products p ON p.product_id = poi.product_id
  WHERE poi.po_id = p_po_id
  ORDER BY poi.po_item_id ASC;
END$$

DROP PROCEDURE IF EXISTS sp_cancel_purchase_order$$
CREATE PROCEDURE sp_cancel_purchase_order(
  IN p_po_id INT,
  IN p_reason TEXT,
  IN p_user_id INT
)
BEGIN
  DECLARE v_status VARCHAR(30);
  DECLARE v_existing_notes TEXT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND is_active = 1) THEN
    SIGNAL SQLSTATE '45001' SET MESSAGE_TEXT = 'Valid active user is required.';
  END IF;

  START TRANSACTION;

  SELECT status, notes
    INTO v_status, v_existing_notes
    FROM purchase_orders
   WHERE po_id = p_po_id
   FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45002' SET MESSAGE_TEXT = 'Purchase order not found.';
  END IF;

  IF v_status = 'CANCELLED' THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Purchase order is already cancelled.';
  END IF;

  IF v_status IN ('RECEIVED', 'PARTIALLY_RECEIVED') THEN
    SIGNAL SQLSTATE '45004' SET MESSAGE_TEXT = 'Cannot cancel a purchase order that has already received stock.';
  END IF;

  UPDATE purchase_orders
     SET status = 'CANCELLED',
         notes = CASE
           WHEN NULLIF(TRIM(p_reason), '') IS NOT NULL THEN
             CONCAT(COALESCE(CONCAT(v_existing_notes, '\n'), ''), 'Cancelled: ', TRIM(p_reason))
           ELSE v_existing_notes
         END
   WHERE po_id = p_po_id;

  COMMIT;

  SELECT po.*, s.supplier_name, u.full_name AS created_by_name
  FROM purchase_orders po
  JOIN suppliers s ON s.supplier_id = po.supplier_id
  JOIN users u ON u.user_id = po.created_by
  WHERE po.po_id = p_po_id;
END$$

-- ============================================================================
-- REPORT PROCEDURES
-- ============================================================================

DROP PROCEDURE IF EXISTS sp_get_inventory_report$$
CREATE PROCEDURE sp_get_inventory_report(
  IN p_category_id INT,
  IN p_supplier_id INT
)
BEGIN
  SELECT *
  FROM vw_inventory_summary v
  WHERE (p_category_id IS NULL OR v.category_id = p_category_id)
    AND (p_supplier_id IS NULL OR v.supplier_id = p_supplier_id)
  ORDER BY v.stock_value DESC, v.product_name ASC;

  SELECT
    COUNT(*) AS total_products,
    COALESCE(SUM(v.current_quantity), 0) AS total_units,
    COALESCE(SUM(v.stock_value), 0.00) AS total_valuation,
    SUM(CASE WHEN v.current_quantity <= v.min_stock_level THEN 1 ELSE 0 END) AS low_stock_count
  FROM vw_inventory_summary v
  WHERE (p_category_id IS NULL OR v.category_id = p_category_id)
    AND (p_supplier_id IS NULL OR v.supplier_id = p_supplier_id);
END$$

DROP PROCEDURE IF EXISTS sp_get_stock_movement_report$$
CREATE PROCEDURE sp_get_stock_movement_report(
  IN p_start_date DATE,
  IN p_end_date DATE,
  IN p_product_id INT,
  IN p_category_id INT,
  IN p_supplier_id INT,
  IN p_transaction_type VARCHAR(20)
)
BEGIN
  DECLARE v_type VARCHAR(20);
  SET v_type = NULLIF(TRIM(p_transaction_type), '');

  SELECT *
  FROM vw_stock_movement m
  WHERE (p_start_date IS NULL OR DATE(m.transaction_date) >= p_start_date)
    AND (p_end_date IS NULL OR DATE(m.transaction_date) <= p_end_date)
    AND (p_product_id IS NULL OR m.product_id = p_product_id)
    AND (p_category_id IS NULL OR m.category_id = p_category_id)
    AND (p_supplier_id IS NULL OR m.supplier_id = p_supplier_id)
    AND (v_type IS NULL OR m.transaction_type = v_type)
  ORDER BY m.transaction_date DESC, m.transaction_id DESC;

  SELECT
    DATE(m.transaction_date) AS movement_date,
    SUM(CASE WHEN m.transaction_type IN ('STOCK_IN', 'PO_RECEIVE', 'OPENING_STOCK') THEN m.quantity ELSE 0 END) AS total_in,
    SUM(CASE WHEN m.transaction_type = 'STOCK_OUT' THEN m.quantity ELSE 0 END) AS total_out,
    COUNT(*) AS transaction_count
  FROM vw_stock_movement m
  WHERE (p_start_date IS NULL OR DATE(m.transaction_date) >= p_start_date)
    AND (p_end_date IS NULL OR DATE(m.transaction_date) <= p_end_date)
    AND (p_product_id IS NULL OR m.product_id = p_product_id)
    AND (p_category_id IS NULL OR m.category_id = p_category_id)
    AND (p_supplier_id IS NULL OR m.supplier_id = p_supplier_id)
    AND (v_type IS NULL OR m.transaction_type = v_type)
  GROUP BY DATE(m.transaction_date)
  ORDER BY movement_date ASC;
END$$

DROP PROCEDURE IF EXISTS sp_get_low_stock_report$$
CREATE PROCEDURE sp_get_low_stock_report(
  IN p_category_id INT,
  IN p_supplier_id INT
)
BEGIN
  SELECT *
  FROM vw_low_stock_products l
  WHERE (p_category_id IS NULL OR l.category_id = p_category_id)
    AND (p_supplier_id IS NULL OR l.supplier_id = p_supplier_id)
  ORDER BY l.current_quantity ASC, l.shortage_quantity DESC;
END$$

DELIMITER ;

