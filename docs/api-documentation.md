# StockFlow – REST API Documentation

Base URL: `http://localhost:5000/api` (proxied at `/api` in Vite development mode).

All protected endpoints require an `Authorization: Bearer <jwt_token>` header obtained from `POST /api/auth/login`.

## Response Format

**Success:**
```json
{
  "success": true,
  "data": {}
}
```

**Error:**
```json
{
  "success": false,
  "code": "BUSINESS_RULE_VIOLATION",
  "message": "Insufficient stock available for requested Stock Out quantity."
}
```

---

## 1. Health & Authentication

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Verifies API uptime and MySQL pool connectivity |
| `POST` | `/api/auth/login` | Public | Authenticates `username` & `password` via `bcrypt`, returns JWT + user profile |
| `POST` | `/api/auth/logout` | Authenticated | Revokes the active JWT `jti` on the server |
| `GET` | `/api/auth/me` | Authenticated | Returns the current active user profile |
| `POST` | `/api/auth/change-password` | Authenticated | Verifies `current_password` and hashes `new_password` |

## 2. User Management (`ADMIN` Only)

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/users` | Lists all user accounts (omits `password_hash`) |
| `POST` | `/api/users` | Creates an `ADMIN` or `STAFF` account (`password` min 8 chars) |
| `PATCH` | `/api/users/:id` | Updates `full_name`, `email`, `role`, or `is_active` |

## 3. Dashboard

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard` | Authenticated | Returns KPIs (`vw_dashboard_kpis`), category breakdown, low-stock alerts, pending POs, recent transactions, and 30-day chart series |

## 4. Categories

| Method | Endpoint | Access | Stored Procedure | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/categories` | Authenticated | `sp_get_categories` | Lists all categories with product counts |
| `POST` | `/api/categories` | `ADMIN` | `sp_add_category` | Creates a unique category |
| `PUT` | `/api/categories/:id` | `ADMIN` | `sp_update_category` | Updates category name/description |
| `DELETE` | `/api/categories/:id` | `ADMIN` | `sp_delete_category` | Deletes unreferenced category (`422` if products exist) |

## 5. Products

| Method | Endpoint | Access | Stored Procedure / View | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/products` | Authenticated | `sp_search_products` | Paginated search (`search`, `category_id`, `low_stock_only`, `page`, `limit`) |
| `GET` | `/api/products/low-stock` | Authenticated | `vw_low_stock_products` | Lists products with `current_quantity <= min_stock_level` |
| `GET` | `/api/products/:id` | Authenticated | `sp_get_product` | Fetches single product summary |
| `POST` | `/api/products` | `ADMIN` | `sp_add_product` | Creates product and optional `OPENING_STOCK` ledger entry |
| `PUT` | `/api/products/:id` | `ADMIN` | `sp_update_product` | Updates product metadata (never modifies stock directly) |
| `DELETE` | `/api/products/:id` | `ADMIN` | `sp_delete_product` | Deletes product (`422` if ledger or PO records exist) |

## 6. Suppliers

| Method | Endpoint | Access | Stored Procedure / View | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/suppliers` | Authenticated | `sp_get_suppliers` | Lists suppliers with order metrics (`?search=`) |
| `GET` | `/api/suppliers/:id` | Authenticated | `vw_supplier_purchase_summary` | Returns supplier details, products, and PO history |
| `POST` | `/api/suppliers` | `ADMIN` | `sp_add_supplier` | Creates supplier (unique name & email) |
| `PUT` | `/api/suppliers/:id` | `ADMIN` | `sp_update_supplier` | Updates supplier details |
| `DELETE` | `/api/suppliers/:id` | `ADMIN` | `sp_delete_supplier` | Deletes supplier (`422` if products/POs/ledger reference it) |

## 7. Stock Movements & Ledger (`ADMIN`, `STAFF`)

| Method | Endpoint | Stored Procedure | Description |
| --- | --- | --- | --- |
| `POST` | `/api/stock/in` | `sp_stock_in` | Records manual stock receipt (`product_id`, `quantity > 0`, optional `supplier_id`, `reference_number`, `notes`) |
| `POST` | `/api/stock/out` | `sp_stock_out` | Issues stock (`product_id`, `quantity > 0`, `reason`, optional `reference_number`, `notes`); returns `422` if insufficient stock |
| `GET` | `/api/stock/history` | `sp_get_stock_history` | Paginated immutable ledger (`product_id`, `transaction_type`, `supplier_id`, `start_date`, `end_date`, `page`, `limit`) |

## 8. Purchase Orders (`ADMIN` Only)

| Method | Endpoint | Stored Procedure | Description |
| --- | --- | --- | --- |
| `GET` | `/api/purchase-orders` | — | Lists POs with ordered/received/remaining sums (`status`, `supplier_id`, `search`) |
| `GET` | `/api/purchase-orders/:id` | — | Returns PO header and line items |
| `POST` | `/api/purchase-orders` | `sp_create_purchase_order` | Creates `PENDING` PO without altering stock |
| `PUT` | `/api/purchase-orders/:id` | `sp_update_purchase_order` | Edits a `PENDING` PO |
| `POST` | `/api/purchase-orders/:id/receive` | `sp_receive_purchase_order` | Records partial or full item receipts atomically (`PO_RECEIVE` ledger entries) |
| `POST` | `/api/purchase-orders/:id/cancel` | `sp_cancel_purchase_order` | Cancels a `PENDING` PO |

## 9. Reports (`ADMIN` Only)

| Method | Endpoint | Source | Description |
| --- | --- | --- | --- |
| `GET` | `/api/reports/inventory` | `sp_get_inventory_report` | Current inventory & valuation summary |
| `GET` | `/api/reports/low-stock` | `sp_get_low_stock_report` | Low-stock & reorder suggestion report |
| `GET` | `/api/reports/stock-movement` | `sp_get_stock_movement_report` | Filtered movements + daily chart aggregation |
| `GET` | `/api/reports/valuation` | `vw_inventory_valuation` | Category-wise inventory valuation |
| `GET` | `/api/reports/suppliers` | `vw_supplier_purchase_summary` | Supplier purchase volume & spend |
| `GET` | `/api/reports/purchase-orders` | `purchase_orders` + `purchase_order_items` | Filtered PO status & fulfillment report |
| `GET` | `/api/reports/audit-logs` | `audit_log` | Database trigger audit log |
