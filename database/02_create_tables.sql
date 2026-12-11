-- ============================================================================
-- StockFlow Inventory Management System
-- File: 02_create_tables.sql
-- Purpose: Create all core relational tables using InnoDB
-- Compatible with MySQL 8.0+ and MySQL Workbench
-- ============================================================================

USE stockflow_db;

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  role ENUM('ADMIN', 'STAFF') NOT NULL DEFAULT 'STAFF',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. CATEGORIES
CREATE TABLE IF NOT EXISTS categories (
  category_id INT AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. SUPPLIERS
CREATE TABLE IF NOT EXISTS suppliers (
  supplier_id INT AUTO_INCREMENT PRIMARY KEY,
  supplier_name VARCHAR(150) NOT NULL,
  contact_person VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  address VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 4. PRODUCTS
CREATE TABLE IF NOT EXISTS products (
  product_id INT AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(64) NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  description TEXT NULL,
  image_url VARCHAR(500) NULL,
  category_id INT NOT NULL,
  supplier_id INT NOT NULL,
  unit_price DECIMAL(12, 2) NOT NULL,
  current_quantity INT NOT NULL DEFAULT 0,
  min_stock_level INT NOT NULL DEFAULT 10,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 5. PURCHASE_ORDERS
CREATE TABLE IF NOT EXISTS purchase_orders (
  po_id INT AUTO_INCREMENT PRIMARY KEY,
  po_number VARCHAR(40) NOT NULL,
  supplier_id INT NOT NULL,
  status ENUM('PENDING', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  order_date DATE NOT NULL,
  expected_date DATE NULL,
  total_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  created_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 6. PURCHASE_ORDER_ITEMS
CREATE TABLE IF NOT EXISTS purchase_order_items (
  po_item_id INT AUTO_INCREMENT PRIMARY KEY,
  po_id INT NOT NULL,
  product_id INT NOT NULL,
  ordered_quantity INT NOT NULL,
  received_quantity INT NOT NULL DEFAULT 0,
  unit_cost DECIMAL(12, 2) NOT NULL,
  line_total DECIMAL(14, 2) GENERATED ALWAYS AS (CAST(ordered_quantity * unit_cost AS DECIMAL(14, 2))) STORED
) ENGINE=InnoDB;

-- 7. STOCK_TRANSACTIONS (Append-only immutable stock ledger)
CREATE TABLE IF NOT EXISTS stock_transactions (
  transaction_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  transaction_type ENUM('STOCK_IN', 'STOCK_OUT', 'PO_RECEIVE', 'OPENING_STOCK') NOT NULL,
  quantity INT NOT NULL,
  quantity_before INT NOT NULL,
  quantity_after INT NOT NULL,
  supplier_id INT NULL,
  po_id INT NULL,
  po_item_id INT NULL,
  reference_number VARCHAR(100) NULL,
  reason VARCHAR(255) NULL,
  notes TEXT NULL,
  transaction_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by INT NOT NULL
) ENGINE=InnoDB;

-- 8. AUDIT_LOG
CREATE TABLE IF NOT EXISTS audit_log (
  audit_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  table_name VARCHAR(64) NOT NULL,
  record_id BIGINT NOT NULL,
  action ENUM('INSERT', 'UPDATE', 'DELETE') NOT NULL,
  old_values JSON NULL,
  new_values JSON NULL,
  changed_by INT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 9. STOCK_OPERATION_GUARD
-- Transactional, single-use authorization registry used strictly by stored
-- procedures and triggers to guarantee every stock quantity mutation is paired
-- atomically with an immutable stock_transactions ledger entry.
CREATE TABLE IF NOT EXISTS stock_operation_guard (
  guard_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  connection_id BIGINT NOT NULL,
  product_id INT NOT NULL,
  operation_type ENUM('STOCK_IN', 'STOCK_OUT', 'PO_RECEIVE', 'OPENING_STOCK') NOT NULL,
  expected_before INT NOT NULL,
  expected_after INT NOT NULL,
  ledger_recorded TINYINT(1) NOT NULL DEFAULT 0,
  actor_user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

