# StockFlow – Database Design & SQL Business Logic

## 1. Design Philosophy: Database as Single Source of Truth

StockFlow enforces all critical inventory invariants directly inside MySQL 8.0 (`stockflow_db`) rather than relying on application-layer calculations. The Express.js backend handles authentication, request validation, HTTP routing, and error mapping, while delegating inventory state changes and reporting to stored procedures, triggers, constraints, and views.

## 2. Schema Overview

The database consists of 8 core domain tables plus 1 internal transactional guard table:

1. `users` — Authenticated application accounts (`ADMIN`, `STAFF`) with `bcrypt` password hashes and `is_active` status.
2. `categories` — Product classification taxonomy.
3. `suppliers` — Procurement vendor directory.
4. `products` — SKU catalog with `unit_price` (`DECIMAL(12,2)`), `current_quantity`, and `min_stock_level`.
5. `purchase_orders` — Supplier purchase order headers (`PENDING`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED`).
6. `purchase_order_items` — Line items tracking `ordered_quantity`, `received_quantity`, `unit_cost`, and a stored generated column `line_total`.
7. `stock_transactions` — Append-only `BIGINT` stock ledger recording every `OPENING_STOCK`, `STOCK_IN`, `STOCK_OUT`, and `PO_RECEIVE` event with `quantity_before` and `quantity_after`.
8. `audit_log` — JSON-diff (`old_values`, `new_values`) audit history populated automatically by `AFTER` triggers.
9. `stock_operation_guard` — InnoDB transactional single-use guard table coordinating stored procedures and triggers.

## 3. Stored Procedures (23 Total)

| Module | Procedure | Responsibility & Transaction Guarantees |
| --- | --- | --- |
| **Categories** | `sp_get_categories` | Lists categories with product count and unit totals via `LEFT JOIN` + `GROUP BY` |
| | `sp_add_category` | Validates uniqueness and creates category inside a transaction |
| | `sp_update_category` | Updates category metadata with case-insensitive duplicate check |
| | `sp_delete_category` | Rejects deletion (`SQLSTATE 45004`) if products reference the category |
| **Products** | `sp_add_product` | Initializes product at `0` stock and atomically records `OPENING_STOCK` ledger entry when `opening_stock > 0` |
| | `sp_update_product` | Updates product metadata/price/threshold while protecting `current_quantity` |
| | `sp_delete_product` | Rejects deletion (`SQLSTATE 45004`) if `stock_transactions` or `purchase_order_items` depend on the product |
| | `sp_get_product` | Fetches enriched product row from `vw_inventory_summary` |
| | `sp_search_products` | Paginated search by SKU/name, category filter, and low-stock filter |
| **Suppliers** | `sp_add_supplier` | Validates required fields and unique name/email |
| | `sp_update_supplier` | Updates vendor details with uniqueness enforcement |
| | `sp_delete_supplier` | Blocks deletion (`SQLSTATE 45004`) if POs, products, or stock transactions reference the supplier |
| | `sp_get_suppliers` | Searches suppliers via `vw_supplier_purchase_summary` |
| **Stock** | `sp_stock_in` | Locks product row (`FOR UPDATE`), inserts ledger entry, increments `current_quantity` |
| | `sp_stock_out` | Locks product row (`FOR UPDATE`), rejects over-issuance (`45004`), decrements `current_quantity` |
| | `sp_get_stock_history` | Paginated ledger search filtered by product, type, supplier, and date range |
| **Purchase Orders** | `sp_create_purchase_order` | Parses `JSON_TABLE` items, validates uniqueness/costs, generates `PO-YYYYMMDD-XXXXX`, creates `PENDING` PO without altering stock |
| | `sp_update_purchase_order` | Replaces items and recalculates `total_amount` for `PENDING` POs only |
| | `sp_receive_purchase_order` | Locks PO, line items, and products (`FOR UPDATE`); blocks `CANCELLED` or fully `RECEIVED` POs; blocks over-receiving; increments `current_quantity` and `received_quantity`; sets `PARTIALLY_RECEIVED` or `RECEIVED` |
| | `sp_cancel_purchase_order` | Cancels `PENDING` POs only; blocks cancelling partially/fully received POs |
| **Reports** | `sp_get_inventory_report` | Returns inventory valuation list and aggregate totals |
| | `sp_get_stock_movement_report` | Returns filtered transactions plus daily Stock-In/Out aggregations |
| | `sp_get_low_stock_report` | Returns products where `current_quantity <= min_stock_level` |

### Standardized `SQLSTATE` Error Mapping
- `45001` → Input validation failure (mapped to HTTP `400`)
- `45002` → Entity not found (mapped to HTTP `404`)
- `45003` → Duplicate unique key (mapped to HTTP `409`)
- `45004` → Inventory business rule violation (mapped to HTTP `422`)
- `45000` → Trigger policy / immutability enforcement (mapped to HTTP `422`)

## 4. Secure Anti-Bypass Architecture (No Insecure Session Variable)

Naive implementations rely on `SET @bypass_trigger = 1` session variables, which any caller can forge and which remain active if a procedure aborts before resetting. StockFlow eliminates this weakness with a **Transactional Single-Use Guard + Immutable Ledger + Least-Privilege Role** design:

1. **Product Initialization Guard (`trg_products_before_insert`)**: Rejects inserting any product with `current_quantity <> 0` directly. `sp_add_product` inserts at `0` and immediately executes a guarded `OPENING_STOCK` ledger movement if `opening_stock > 0`.
2. **Row-Scoped InnoDB Guard (`stock_operation_guard`)**: Inside an active transaction (`START TRANSACTION`), `sp_stock_in`, `sp_stock_out`, `sp_receive_purchase_order`, and `sp_add_product` lock the product row with `SELECT ... FOR UPDATE` and insert an exact guard row keyed by `(CONNECTION_ID(), product_id, operation_type, expected_before, expected_after, ledger_recorded = 0)`. Because it is an InnoDB table, any `ROLLBACK` automatically erases the guard.
3. **Ledger Verification (`trg_stock_transactions_before_insert`)**: Verifies a matching unconsumed guard exists, validates `quantity_after` arithmetic, and flips `ledger_recorded = 1`.
4. **Stock Mutation Verification (`trg_products_before_update` & `trg_products_after_update`)**: Rejects any `UPDATE products` changing `current_quantity` unless a matching guard has `ledger_recorded = 1`. Immediately after the update, `trg_products_after_update` deletes the guard (strictly single-use) and writes one `audit_log` entry.
5. **Immutable Ledger (`trg_stock_transactions_before_update`, `trg_stock_transactions_before_delete`)**: Unconditionally blocks `UPDATE` and `DELETE` on `stock_transactions`.
6. **Least-Privilege Application User (`stockflow_app`)**: Express connects as `stockflow_app`, which has only `SELECT, EXECUTE` on `stockflow_db.*` and `INSERT, UPDATE` on `stockflow_db.users`—blocking direct `UPDATE`/`DELETE` on `products` and `stock_transactions` at the MySQL privilege layer as well.

## 5. Views (8 Total)

- `vw_inventory_summary` — Product catalog joined with category, supplier, calculated `stock_value`, and `stock_status`.
- `vw_low_stock_products` — Products with `current_quantity <= min_stock_level`, shortage, and suggested reorder quantities.
- `vw_inventory_valuation` — Category-level `COUNT`, `SUM`, `AVG(unit_price)`, and total valuation.
- `vw_stock_movement` — Denormalized ledger view joining products, categories, suppliers, POs, and users.
- `vw_supplier_purchase_summary` — Supplier performance metrics (`total_orders`, `open_orders`, `received_orders`, `total_spend`).
- `vw_pending_purchase_orders` — Open POs (`PENDING`, `PARTIALLY_RECEIVED`) with ordered/received/remaining item totals.
- `vw_dashboard_kpis` — Single-row aggregate KPI snapshot powering the Dashboard.
- `vw_stock_by_category` — Unit and valuation totals grouped by category for dashboard charts.
