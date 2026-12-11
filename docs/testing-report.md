# StockFlow – Testing & Verification Report

## 1. Test Environment

- **Database Engine**: MySQL 8.0.44 (`stockflow_db` for dev/E2E, `stockflow_test_db` for Jest integration tests)
- **Database Account**: Least-privilege `stockflow_app` (`SELECT, EXECUTE` on schema; `INSERT, UPDATE` on `users` only)
- **Backend**: Node.js v23.6.0, Express.js 4.21.2, Jest 29.7.0, Supertest 7.0.0
- **Frontend**: React 18.3.1, Vite 6.4.6, Tailwind CSS 3.4.17
- **Browser E2E**: `playwright-core` connected via CDP (`http://127.0.0.1:9222`) to `Chrome/158.0.8127.108`

---

## 2. Database & SQL Integrity Tests

| Check | Target | Result | Details |
| --- | --- | --- | --- |
| Schema & Script Execution (`01`–`08`) | `stockflow_db` | **PASSED** | Executed twice sequentially to verify idempotency (exit code `0`) |
| Tables, Views, Procedures, Triggers | `stockflow_db` | **PASSED** | 9 tables, 8 views, 23 stored procedures, 16 triggers verified |
| Direct `UPDATE products.current_quantity` | Trigger + Privilege | **PASSED** | Blocked (`SQLSTATE 45000` for admin / `ER_TABLEACCESS_DENIED_ERROR` for `stockflow_app`) |
| Direct `INSERT products` with non-zero stock | `trg_products_before_insert` | **PASSED** | Rejected (`SQLSTATE 45000`) |
| Direct `INSERT INTO stock_transactions` | `trg_stock_transactions_before_insert` | **PASSED** | Rejected (`SQLSTATE 45000`) |
| `UPDATE` / `DELETE` on `stock_transactions` | `trg_stock_transactions_before_update/delete` | **PASSED** | Rejected (`SQLSTATE 45000` — immutable ledger) |
| Ledger Reconciliation (`stockflow_db`) | All 10 products | **PASSED** | `10 / 10` match net ledger sum; `0` negative stock |
| Ledger Reconciliation (`stockflow_test_db`) | All 26 test products | **PASSED** | `26 / 26` match net ledger sum; `0` negative stock |

---

## 3. Backend Automated Integration Suite (`npm test`)

Command: `npm test` (`jest --runInBand --forceExit` in `StockFlow/backend`)

- **Test Suites**: **6 passed, 6 total**
- **Tests**: **21 passed, 21 total**

| Suite | Tests Covered | Result |
| --- | --- | --- |
| `tests/auth.test.js` | Admin/Staff login, invalid credentials (`401`), missing/malformed token (`401`), server-side JWT logout revocation (`401`), `STAFF` RBAC restrictions (`403`), Admin user creation, duplicate conflict (`409`), user deactivation (`403`) | **7 / 7 PASSED** |
| `tests/products.test.js` | Category CRUD & delete protection (`422`), Product creation with `OPENING_STOCK` ledger entry, duplicate SKU (`409`), update, safe delete of 0-stock product, delete protection (`422`), input validation (`400`), SKU/low-stock search | **4 / 4 PASSED** |
| `tests/suppliers.test.js` | Supplier CRUD, duplicate check (`409`), detail query, safe delete, referenced supplier delete protection (`422`) | **2 / 2 PASSED** |
| `tests/stock.test.js` | `sp_stock_in`, `sp_stock_out`, insufficient stock rejection (`422`), negative quantity rejection (`400`), 5x concurrent `Promise.all` Stock Out oversell prevention (`SELECT ... FOR UPDATE`), direct SQL mutation block & full ledger consistency | **4 / 4 PASSED** |
| `tests/purchaseOrders.test.js` | Create `PENDING` PO (no stock increase), edit `PENDING` PO, partial receive (`PARTIALLY_RECEIVED`), over-receive prevention (`422`), cancel blocked on partial PO (`422`), full receive (`RECEIVED`), duplicate receive blocked (`422`), cancel `PENDING` PO & reject receiving cancelled PO (`422`) | **2 / 2 PASSED** |
| `tests/reports.test.js` | Dashboard KPIs verified against raw SQL aggregates; Inventory, Low-Stock, Valuation, Stock Movement, Supplier, Purchase Order, and Audit Log endpoints | **2 / 2 PASSED** |

---

## 4. Frontend Production Build & Live Browser E2E Tests

### Vite Production Build (`npm run build`)
- Ran after final UI and security edits → **Exit code 0** (`2088 modules transformed`, `dist/index.html`, CSS, and JS chunks generated).

### Live Browser CDP E2E Suite (`playwright-core` on `Chrome/158.0.8127.108`)
Executed against live Vite (`http://localhost:5173`), Express (`http://localhost:5000`), and MySQL (`stockflow_db`):

| Workflow | Result | Verified Behavior |
| --- | --- | --- |
| Invalid Login Validation | **PASSED** | Error displayed, remained on `/login` |
| Admin Login, Reload Persistence & Dashboard | **PASSED** | Session persisted across reload; KPIs matched `vw_dashboard_kpis` (`10` products, `188` units, `$34,209.12`) |
| Categories CRUD & Delete Protection | **PASSED** | Added, edited, persisted on reload, blocked deleting `Electronics`, deleted temp category |
| Suppliers CRUD, Detail & Delete Protection | **PASSED** | Added, edited, viewed detail modal, blocked deleting `Apex Hardware Distribution`, deleted temp supplier |
| Products CRUD, Search, Details & Delete Protection | **PASSED** | Searched SKU, added `0`-stock item, viewed details, edited, persisted on reload, deleted temp product, blocked deleting `ELC-MON-001` |
| Stock In (`+2` on `PER-KBD-005`) | **PASSED** | MySQL `current_quantity` verified `28 -> 30` |
| Stock Out (Over-issue + Valid `-2`) | **PASSED** | Rejected `9999` units (`422`), issued `2` units (`30 -> 28`) |
| Transaction History Ledger | **PASSED** | `E2E-IN-01` and `E2E-OUT-01` visible in `/transactions` |
| Purchase Orders Full Lifecycle | **PASSED** | Created `PENDING` PO (stock unchanged), edited qty, partial receive (`PARTIALLY_RECEIVED`, `+1`), full receive (`RECEIVED`, `+3`), and created + cancelled second PO (`CANCELLED`) |
| All 7 Reports Tabs | **PASSED** | Verified Current Inventory, Low-Stock Alerts, Stock Movement, Inventory Valuation, Supplier Purchases, Purchase Orders, and Audit Log |
| Settings & User Management | **PASSED** | Created and deactivated temporary staff account |
| Logout & Staff RBAC | **PASSED** | Logged out, logged in as `STAFF`, verified admin sidebar links hidden and direct navigation to `/purchase-orders` and `/reports` redirected |

---

## 5. Bugs Discovered & Fixed During Testing

1. **MySQL 8.0 `ONLY_FULL_GROUP_BY` on Dashboard Chart (`dashboardService.js`)**: `GROUP BY DATE(transaction_date)` differed from `SELECT DATE_FORMAT(DATE(transaction_date), '%Y-%m-%d')`. Fixed `GROUP BY` expression to match `SELECT`.
2. **Confirmation Dialog Remaining Open on `422` Rejection (`CategoriesPage.jsx`, `SuppliersPage.jsx`, `ProductsPage.jsx`, `PurchaseOrdersPage.jsx`)**: Moved `setDeleteTarget(null)` / `setCancelTarget(null)` into `finally` so failed destructive actions close the modal cleanly after displaying the error toast.
3. **Recharts String-Numeric Axis Scaling (`DashboardPage.jsx`, `ReportsPage.jsx`)**: MySQL `SUM()` aggregates returned strings (`"44"`, `"15821.74"`), causing Recharts horizontal bars and Y-axis domains to mis-scale. Coerced numeric chart fields with `Number(...)` and re-verified screenshots (`02_dashboard.png`, `10_reports.png`) with `0` console errors.
4. **Missing Favicon 404 (`index.html`)**: Added inline SVG `<link rel="icon">` eliminating `/favicon.ico` 404 console errors.
5. **Login Page Hardcoded Demo Password Removal (`LoginPage.jsx`)**: Removed hardcoded credential autofill strings from the frontend source before final build.
