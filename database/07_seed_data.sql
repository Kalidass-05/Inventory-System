-- ============================================================================
-- StockFlow Inventory Management System
-- File: 07_seed_data.sql
-- Purpose: Idempotent realistic seed data routed through stored procedures
--          so stock_transactions and audit_log remain 100% consistent.
-- Demo Credentials:
--   ADMIN : username = admin  | password = Admin@123
--   STAFF : username = staff  | password = Staff@123
-- Compatible with MySQL 8.0+ and MySQL Workbench
-- ============================================================================

USE stockflow_db;

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_seed_initial_data$$
CREATE PROCEDURE sp_seed_initial_data()
BEGIN
  DECLARE v_admin_id INT;
  DECLARE v_staff_id INT;
  DECLARE v_cat_elec INT;
  DECLARE v_cat_net INT;
  DECLARE v_cat_periph INT;
  DECLARE v_cat_stor INT;
  DECLARE v_cat_office INT;
  DECLARE v_sup_apex INT;
  DECLARE v_sup_nova INT;
  DECLARE v_sup_metro INT;
  DECLARE v_sup_zenith INT;
  DECLARE v_prod_id INT;
  DECLARE v_po_id INT;
  DECLARE v_po_item_1 INT;
  DECLARE v_po_item_2 INT;

  -- Seed Users if not already present
  IF NOT EXISTS (SELECT 1 FROM users WHERE username = 'admin') THEN
    INSERT INTO users (username, password_hash, full_name, email, role, is_active)
    VALUES (
      'admin',
      '$2b$10$8X9JQaSfGrUdWS0pID2JiOEq.5qy2OPm0C/aeWP2Clc94Cg.SERpW',
      'Alex Morgan',
      'admin@stockflow.local',
      'ADMIN',
      1
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM users WHERE username = 'staff') THEN
    INSERT INTO users (username, password_hash, full_name, email, role, is_active)
    VALUES (
      'staff',
      '$2b$10$6t2KU/XDBIXayMVPHMO3z.Oh.rG.jbNwy1ru8XlQa5PQ3MMMAJIuu',
      'Jordan Lee',
      'staff@stockflow.local',
      'STAFF',
      1
    );
  END IF;

  SELECT user_id INTO v_admin_id FROM users WHERE username = 'admin' LIMIT 1;
  SELECT user_id INTO v_staff_id FROM users WHERE username = 'staff' LIMIT 1;

  -- Only seed catalog & transactions if products table is currently empty
  IF NOT EXISTS (SELECT 1 FROM products) THEN

    -- 1. Categories
    IF NOT EXISTS (SELECT 1 FROM categories WHERE category_name = 'Electronics') THEN
      CALL sp_add_category('Electronics', 'Monitors, laptops, docking stations, and core hardware');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM categories WHERE category_name = 'Networking') THEN
      CALL sp_add_category('Networking', 'Routers, switches, patch panels, and access points');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM categories WHERE category_name = 'Peripherals') THEN
      CALL sp_add_category('Peripherals', 'Keyboards, mice, headsets, and webcams');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM categories WHERE category_name = 'Storage & Backup') THEN
      CALL sp_add_category('Storage & Backup', 'NVMe SSDs, external drives, and NAS media');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM categories WHERE category_name = 'Office Supplies') THEN
      CALL sp_add_category('Office Supplies', 'Printer toners, paper reams, cables, and labels');
    END IF;

    SELECT category_id INTO v_cat_elec FROM categories WHERE category_name = 'Electronics' LIMIT 1;
    SELECT category_id INTO v_cat_net FROM categories WHERE category_name = 'Networking' LIMIT 1;
    SELECT category_id INTO v_cat_periph FROM categories WHERE category_name = 'Peripherals' LIMIT 1;
    SELECT category_id INTO v_cat_stor FROM categories WHERE category_name = 'Storage & Backup' LIMIT 1;
    SELECT category_id INTO v_cat_office FROM categories WHERE category_name = 'Office Supplies' LIMIT 1;

    -- 2. Suppliers
    IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_name = 'Apex Hardware Distribution') THEN
      CALL sp_add_supplier('Apex Hardware Distribution', 'Elena Vance', 'orders@apexhardware.com', '+1-415-555-0142', '480 Market St, Suite 300, San Francisco, CA');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_name = 'NovaNet Telecom Supply') THEN
      CALL sp_add_supplier('NovaNet Telecom Supply', 'Marcus Chen', 'sales@novanet-supply.com', '+1-206-555-0188', '1200 Westlake Ave N, Seattle, WA');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_name = 'Metro Office Essentials') THEN
      CALL sp_add_supplier('Metro Office Essentials', 'Priya Patel', 'supply@metrooffice.com', '+1-312-555-0165', '225 W Wacker Dr, Chicago, IL');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM suppliers WHERE supplier_name = 'Zenith Storage Systems') THEN
      CALL sp_add_supplier('Zenith Storage Systems', 'David Kim', 'procurement@zenithstorage.com', '+1-512-555-0193', '600 Congress Ave, Austin, TX');
    END IF;

    SELECT supplier_id INTO v_sup_apex FROM suppliers WHERE supplier_name = 'Apex Hardware Distribution' LIMIT 1;
    SELECT supplier_id INTO v_sup_nova FROM suppliers WHERE supplier_name = 'NovaNet Telecom Supply' LIMIT 1;
    SELECT supplier_id INTO v_sup_metro FROM suppliers WHERE supplier_name = 'Metro Office Essentials' LIMIT 1;
    SELECT supplier_id INTO v_sup_zenith FROM suppliers WHERE supplier_name = 'Zenith Storage Systems' LIMIT 1;

    -- 3. Products (with realistic opening stock)
    CALL sp_add_product('ELC-MON-001', 'UltraSharp 27" 4K USB-C Monitor', 'IPS 4K UHD monitor with 90W USB-C power delivery', NULL, v_cat_elec, v_sup_apex, 449.99, 24, 8, v_admin_id);
    CALL sp_add_product('ELC-DOC-002', 'Thunderbolt 4 Pro Dock', '12-port aluminum docking station with dual 4K display support', NULL, v_cat_elec, v_sup_apex, 229.00, 18, 6, v_admin_id);
    CALL sp_add_product('NET-SWT-003', 'Gigabit 24-Port Managed Switch', 'Layer-2 rackmount PoE+ network switch', NULL, v_cat_net, v_sup_nova, 319.50, 9, 5, v_admin_id);
    CALL sp_add_product('NET-WAP-004', 'Wi-Fi 6E Enterprise Access Point', 'Tri-band ceiling-mount wireless access point', NULL, v_cat_net, v_sup_nova, 189.00, 6, 8, v_admin_id);
    CALL sp_add_product('PER-KBD-005', 'Mechanical Wireless Keyboard', 'Low-profile tactile wireless keyboard with USB-C recharge', NULL, v_cat_periph, v_sup_apex, 115.00, 35, 10, v_admin_id);
    CALL sp_add_product('PER-MOU-006', 'Ergonomic Precision Mouse', 'Dual-mode Bluetooth and 2.4GHz ergonomic mouse', NULL, v_cat_periph, v_sup_apex, 79.99, 12, 15, v_admin_id);
    CALL sp_add_product('STR-NVME-007', '2TB PCIe 4.0 NVMe SSD', 'High-endurance M.2 solid state drive for workstations', NULL, v_cat_stor, v_sup_zenith, 169.00, 28, 10, v_admin_id);
    CALL sp_add_product('STR-NAS-008', '8TB Enterprise NAS HDD', '7200 RPM CMR SATA drive rated for 24/7 RAID arrays', NULL, v_cat_stor, v_sup_zenith, 214.00, 5, 6, v_admin_id);
    CALL sp_add_product('OFC-TON-009', 'High-Yield Laser Toner Cartridge', 'Black toner cartridge rated for 10,000 pages', NULL, v_cat_office, v_sup_metro, 89.50, 4, 10, v_admin_id);
    CALL sp_add_product('OFC-CBL-010', 'Cat6A Shielded Patch Cable (5ft, 10-Pack)', 'Snagless 10GbE certified patch cables', NULL, v_cat_office, v_sup_metro, 34.00, 42, 12, v_admin_id);

    -- 4. Additional Stock In / Stock Out movements for rich history
    SELECT product_id INTO v_prod_id FROM products WHERE sku = 'ELC-MON-001' LIMIT 1;
    CALL sp_stock_in(v_prod_id, 6, v_sup_apex, 'GRN-2026-101', 'Restock batch from Q4 allocation', v_staff_id);
    CALL sp_stock_out(v_prod_id, 4, 'Department workstation rollout', 'REQ-401', 'Issued to Engineering onboarding', v_staff_id);

    SELECT product_id INTO v_prod_id FROM products WHERE sku = 'PER-KBD-005' LIMIT 1;
    CALL sp_stock_out(v_prod_id, 7, 'New hire IT kits', 'REQ-402', 'Bundled with workstation kits', v_staff_id);

    SELECT product_id INTO v_prod_id FROM products WHERE sku = 'OFC-TON-009' LIMIT 1;
    CALL sp_stock_out(v_prod_id, 4, 'Floor 2 & 3 print room replenishment', 'REQ-403', 'Triggered low-stock alert for toner', v_staff_id);

    -- 5. Purchase Orders (1 RECEIVED, 1 PARTIALLY_RECEIVED, 1 PENDING)
    -- PO #1: Fully received
    CALL sp_create_purchase_order(
      v_sup_zenith,
      DATE_SUB(CURDATE(), INTERVAL 10 DAY),
      DATE_SUB(CURDATE(), INTERVAL 3 DAY),
      'Quarterly SSD replenishment',
      JSON_ARRAY(
        JSON_OBJECT('product_id', (SELECT product_id FROM products WHERE sku = 'STR-NVME-007'), 'ordered_quantity', 10, 'unit_cost', 142.00)
      ),
      v_admin_id
    );
    SELECT MAX(po_id) INTO v_po_id FROM purchase_orders;
    SELECT po_item_id INTO v_po_item_1 FROM purchase_order_items WHERE po_id = v_po_id LIMIT 1;
    CALL sp_receive_purchase_order(
      v_po_id,
      JSON_ARRAY(JSON_OBJECT('po_item_id', v_po_item_1, 'receive_quantity', 10)),
      'DEL-ZEN-881',
      'Full delivery inspected and shelved',
      v_admin_id
    );

    -- PO #2: Partially received
    CALL sp_create_purchase_order(
      v_sup_nova,
      DATE_SUB(CURDATE(), INTERVAL 4 DAY),
      DATE_ADD(CURDATE(), INTERVAL 3 DAY),
      'Branch office networking upgrade',
      JSON_ARRAY(
        JSON_OBJECT('product_id', (SELECT product_id FROM products WHERE sku = 'NET-SWT-003'), 'ordered_quantity', 6, 'unit_cost', 285.00),
        JSON_OBJECT('product_id', (SELECT product_id FROM products WHERE sku = 'NET-WAP-004'), 'ordered_quantity', 10, 'unit_cost', 165.00)
      ),
      v_admin_id
    );
    SELECT MAX(po_id) INTO v_po_id FROM purchase_orders;
    SELECT po_item_id INTO v_po_item_1 FROM purchase_order_items WHERE po_id = v_po_id AND product_id = (SELECT product_id FROM products WHERE sku = 'NET-SWT-003') LIMIT 1;
    CALL sp_receive_purchase_order(
      v_po_id,
      JSON_ARRAY(JSON_OBJECT('po_item_id', v_po_item_1, 'receive_quantity', 4)),
      'DEL-NOVA-214',
      'Partial shipment: 4 switches received, remaining items backordered',
      v_admin_id
    );

    -- PO #3: Pending
    CALL sp_create_purchase_order(
      v_sup_metro,
      CURDATE(),
      DATE_ADD(CURDATE(), INTERVAL 5 DAY),
      'Urgent low-stock office consumables reorder',
      JSON_ARRAY(
        JSON_OBJECT('product_id', (SELECT product_id FROM products WHERE sku = 'OFC-TON-009'), 'ordered_quantity', 20, 'unit_cost', 74.00),
        JSON_OBJECT('product_id', (SELECT product_id FROM products WHERE sku = 'OFC-CBL-010'), 'ordered_quantity', 15, 'unit_cost', 28.00)
      ),
      v_admin_id
    );
  END IF;
END$$

DELIMITER ;

CALL sp_seed_initial_data();
DROP PROCEDURE IF EXISTS sp_seed_initial_data;

