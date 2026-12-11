-- ============================================================================
-- StockFlow Inventory Management System
-- File: 01_create_database.sql
-- Purpose: Create the stockflow_db database with UTF8MB4 support
-- Compatible with MySQL 8.0+ and MySQL Workbench
-- ============================================================================

CREATE DATABASE IF NOT EXISTS stockflow_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE stockflow_db;

