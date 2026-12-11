# StockFlow – Inventory Management System

A full-stack Inventory Management System designed for small and medium-sized businesses using **React**, **Node.js / Express**, and **MySQL 8.0**.

---

## 1. Project Overview

StockFlow helps businesses track products, manage suppliers, record incoming and outgoing stock, process purchase orders, and monitor low-stock risks in real time.

Instead of keeping inventory rules only in application code, StockFlow treats **MySQL as the single source of truth**. Stock balances, concurrent row locking, audit logging, and ledger immutability are enforced directly inside the database using stored procedures, triggers, constraints, and views.

---

## 2. Key Features

- **Dashboard & Inventory Overview**: Live KPI cards (total products, stock units, inventory valuation, low-stock count, out-of-stock count, suppliers, pending POs) plus Recharts visualizations for stock movement and category distribution.
- **Product & Category Management**: Add, edit, view, paginate, search by SKU/name, and filter by category or low-stock status, with database delete protection when historical records exist.
- **Supplier Management**: Maintain vendor contact details, inspect supplied products and order history, and block deletion when purchase orders or products depend on a supplier.
- **Stock In & Stock Out**: Record stock receipts and stock issuances atomically. Over-issuance and negative stock are rejected by MySQL using `SELECT ... FOR UPDATE` row locking.
- **Purchase Order Management**: Create multi-item `PENDING` purchase orders (without increasing stock prematurely), edit pending orders, record partial or full deliveries (`PARTIALLY_RECEIVED` → `RECEIVED`), prevent over-receiving, and cancel pending orders.
- **Low-Stock Alerts**: Automatically identifies products where `current_quantity <= min_stock_level`, highlights shortages, and calculates suggested reorder quantities.
- **Transaction History**: Filterable, paginated, immutable ledger (`stock_transactions`) recording `quantity_before`, `quantity_after`, reference numbers, and the user who recorded each movement.
- **Reports & Analytics**: Inventory valuation, low-stock alerts, stock movement trends, supplier purchase summaries, purchase order fulfillment, audit logs, and CSV export.
- **Authentication & Role-Based Access**: JWT authentication with server-side logout revocation, `bcrypt` password hashing, and `ADMIN` vs. `STAFF` access controls.

---

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 6, JavaScript, Tailwind CSS 3, React Router DOM, Axios, Recharts, Lucide React |
| **Backend** | Node.js, Express.js 4, `mysql2`, `jsonwebtoken`, `bcrypt`, `express-validator`, `dotenv`, `helmet`, `cors` |
| **Database** | MySQL 8.0 (InnoDB, Stored Procedures, Triggers, Views, Constraints, Foreign Keys, Indexes) |
| **Testing** | Jest, Supertest, MySQL integration tests, Playwright Core (CDP browser E2E) |

---

## 4. Database Highlights

The `stockflow_db` schema is normalized and enforces business rules at the database layer:

- **9 Tables**: `users`, `categories`, `suppliers`, `products`, `purchase_orders`, `purchase_order_items`, `stock_transactions`, `audit_log`, and `stock_operation_guard`.
- **23 Stored Procedures**: Handle all product, category, supplier, stock movement, purchase order, and report operations inside `START TRANSACTION` / `COMMIT` / `ROLLBACK` blocks with `SELECT ... FOR UPDATE` locking and `SQLSTATE` error codes.
- **16 Triggers**: Prevent direct `UPDATE` on `products.current_quantity` or `INSERT`/`UPDATE`/`DELETE` on `stock_transactions` (using a transactional single-use guard instead of an insecure session variable), and write `JSON_OBJECT` diffs to `audit_log`.
- **8 Views**: `vw_dashboard_kpis`, `vw_inventory_summary`, `vw_low_stock_products`, `vw_inventory_valuation`, `vw_stock_movement`, `vw_supplier_purchase_summary`, `vw_pending_purchase_orders`, and `vw_stock_by_category`.
- **Constraints & Indexes**: Unique constraints (`sku`, `po_number`, `username`, `email`), `CHECK` constraints (`current_quantity >= 0`, `unit_price >= 0`), `ON DELETE RESTRICT` foreign keys, and composite indexes on search/date columns.

For schema diagrams and detailed SQL documentation, see [docs/er-diagram.md](docs/er-diagram.md) and [docs/database-design.md](docs/database-design.md).

---

## 5. Project Architecture

```text
React + Vite UI (Port 5173)
        │  Axios + Bearer JWT (/api/*)
        ▼
Express.js REST API (Port 5000)
  ├── Auth & RBAC Middleware (JWT + ADMIN/STAFF checks)
  ├── Input Validators (express-validator)
  └── Lightweight Services (mysql2/promise pool, least-privilege DB user)
        │  Parameterized CALL sp_* & SELECT vw_*
        ▼
MySQL 8.0 (stockflow_db)
  └── Stored Procedures, Triggers, Constraints, Views & Immutable Ledger
```

- The **React frontend** handles UI state, form validation, charts, and protected routing.
- The **Express backend** validates requests, verifies JWT tokens and user roles, executes parameterized calls to MySQL stored procedures/views, and maps database errors to safe HTTP status codes (`400`, `404`, `409`, `422`).
- **MySQL** performs all stock arithmetic, concurrency locking, and audit logging atomically.

---

## 6. Installation and Setup

### Prerequisites
- Node.js (v20+) and npm
- MySQL Server 8.0+

### Step 1: Initialize the MySQL Database
Run the SQL scripts in order inside MySQL Workbench or the MySQL CLI:

1. `database/01_create_database.sql`
2. `database/02_create_tables.sql`
3. `database/03_constraints_indexes.sql`
4. `database/04_stored_procedures.sql`
5. `database/05_triggers.sql`
6. `database/06_views.sql`
7. `database/07_seed_data.sql`

Configure a dedicated least-privilege MySQL user (e.g., `stockflow_app`) with `SELECT, EXECUTE` on `stockflow_db.*` and `INSERT, UPDATE` on `stockflow_db.users`, and set local user passwords before signing in (see `docs/database-design.md`).

### Step 2: Configure & Run the Backend
```bash
cd StockFlow/backend
npm install
cp .env.example .env
# Update .env with your local DB host, database user/password, and JWT secret
npm run dev
```
The API listens on `http://localhost:5000` (health check: `GET /api/health`).

### Step 3: Configure & Run the Frontend
```bash
cd StockFlow/frontend
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## 7. Testing

All layers of StockFlow were verified against live MySQL 8.0.44:

- **Backend Integration Tests (`cd StockFlow/backend && npm test`)**:
  - **6 / 6 test suites passed, 21 / 21 tests passed** (Jest + Supertest against MySQL, covering authentication, JWT logout revocation, RBAC, CRUD validation, concurrent `Stock Out` oversell prevention, purchase order partial/full receiving & cancellation, and report accuracy).
- **Frontend Production Build (`cd StockFlow/frontend && npm run build`)**:
  - **Passed** (Vite build exited with code `0`, transforming 2,088 modules cleanly).
- **Browser End-to-End Tests (`playwright-core` via Chrome CDP)**:
  - **12 / 12 workflows passed** across Login, Dashboard, Categories, Suppliers, Products, Stock In/Out, Transaction History, Purchase Orders, all 7 Report tabs, Settings/User Management, and Staff RBAC with `0` page errors and `0` server `5xx` responses.

See [docs/testing-report.md](docs/testing-report.md) and [docs/api-documentation.md](docs/api-documentation.md) for full details.

---

## 8. Project Structure

```text
StockFlow/
├── backend/          # Express REST API, validators, services, Jest/Supertest suite
├── database/         # Numbered MySQL 8.0 scripts (01_create_database.sql .. 08_test_queries.sql)
├── docs/             # ER diagram, database design, API docs, testing report, screenshots
├── frontend/         # React + Vite + Tailwind CSS application
├── .gitignore
└── README.md
```
