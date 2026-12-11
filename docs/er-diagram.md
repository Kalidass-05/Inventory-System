# StockFlow – Entity-Relationship (ER) Diagram

`stockflow_db` is designed in Third Normal Form (3NF) using InnoDB with strict referential integrity, check constraints, an immutable stock ledger (`stock_transactions`), an automated audit trail (`audit_log`), and a transactional single-use mutation guard (`stock_operation_guard`).

```mermaid
erDiagram
    USERS ||--o{ PURCHASE_ORDERS : "creates (created_by)"
    USERS ||--o{ STOCK_TRANSACTIONS : "records (created_by)"
    USERS ||--o{ AUDIT_LOG : "acts (changed_by)"
    USERS ||--o{ STOCK_OPERATION_GUARD : "authorizes (actor_user_id)"

    CATEGORIES ||--o{ PRODUCTS : "classifies (category_id)"
    SUPPLIERS ||--o{ PRODUCTS : "supplies (supplier_id)"
    SUPPLIERS ||--o{ PURCHASE_ORDERS : "receives (supplier_id)"
    SUPPLIERS ||--o{ STOCK_TRANSACTIONS : "sourced_from (supplier_id)"

    PRODUCTS ||--o{ PURCHASE_ORDER_ITEMS : "ordered_in (product_id)"
    PRODUCTS ||--o{ STOCK_TRANSACTIONS : "tracked_by (product_id)"
    PRODUCTS ||--o{ STOCK_OPERATION_GUARD : "locks (product_id)"

    PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_ITEMS : "contains (po_id)"
    PURCHASE_ORDERS ||--o{ STOCK_TRANSACTIONS : "fulfills (po_id)"
    PURCHASE_ORDER_ITEMS ||--o{ STOCK_TRANSACTIONS : "receipt_line (po_item_id)"

    USERS {
        INT user_id PK
        VARCHAR username UK
        VARCHAR password_hash
        VARCHAR full_name
        VARCHAR email UK
        ENUM role
        TINYINT is_active
        DATETIME created_at
        DATETIME updated_at
    }

    CATEGORIES {
        INT category_id PK
        VARCHAR category_name UK
        VARCHAR description
        DATETIME created_at
    }

    SUPPLIERS {
        INT supplier_id PK
        VARCHAR supplier_name UK
        VARCHAR contact_person
        VARCHAR email UK
        VARCHAR phone
        VARCHAR address
        DATETIME created_at
        DATETIME updated_at
    }

    PRODUCTS {
        INT product_id PK
        VARCHAR sku UK
        VARCHAR product_name
        TEXT description
        VARCHAR image_url
        INT category_id FK
        INT supplier_id FK
        DECIMAL unit_price
        INT current_quantity
        INT min_stock_level
        DATETIME created_at
        DATETIME updated_at
    }

    PURCHASE_ORDERS {
        INT po_id PK
        VARCHAR po_number UK
        INT supplier_id FK
        ENUM status
        DATE order_date
        DATE expected_date
        DECIMAL total_amount
        TEXT notes
        INT created_by FK
        DATETIME created_at
        DATETIME updated_at
    }

    PURCHASE_ORDER_ITEMS {
        INT po_item_id PK
        INT po_id FK
        INT product_id FK
        INT ordered_quantity
        INT received_quantity
        DECIMAL unit_cost
        DECIMAL line_total
    }

    STOCK_TRANSACTIONS {
        BIGINT transaction_id PK
        INT product_id FK
        ENUM transaction_type
        INT quantity
        INT quantity_before
        INT quantity_after
        INT supplier_id FK
        INT po_id FK
        INT po_item_id FK
        VARCHAR reference_number
        VARCHAR reason
        TEXT notes
        DATETIME transaction_date
        INT created_by FK
    }

    AUDIT_LOG {
        BIGINT audit_id PK
        VARCHAR table_name
        BIGINT record_id
        ENUM action
        JSON old_values
        JSON new_values
        INT changed_by FK
        DATETIME changed_at
    }

    STOCK_OPERATION_GUARD {
        BIGINT guard_id PK
        BIGINT connection_id
        INT product_id FK
        ENUM operation_type
        INT expected_before
        INT expected_after
        TINYINT ledger_recorded
        INT actor_user_id FK
        DATETIME created_at
    }
```

## Key Relationship & Integrity Rules

| Relationship | Foreign Key | `ON DELETE` Rule | `ON UPDATE` Rule | Purpose |
| --- | --- | --- | --- | --- |
| `products -> categories` | `fk_products_category` | `RESTRICT` | `CASCADE` | Prevents deleting categories with assigned products |
| `products -> suppliers` | `fk_products_supplier` | `RESTRICT` | `CASCADE` | Prevents deleting suppliers linked to products |
| `purchase_orders -> suppliers` | `fk_po_supplier` | `RESTRICT` | `CASCADE` | Prevents deleting suppliers with purchase orders |
| `purchase_orders -> users` | `fk_po_created_by` | `RESTRICT` | `CASCADE` | Preserves PO creator accountability |
| `purchase_order_items -> purchase_orders` | `fk_poi_po` | `CASCADE` | `CASCADE` | Line items belong strictly to parent PO |
| `purchase_order_items -> products` | `fk_poi_product` | `RESTRICT` | `CASCADE` | Blocks deleting products referenced by POs |
| `stock_transactions -> products` | `fk_st_product` | `RESTRICT` | `CASCADE` | Preserves historical stock ledger integrity |
| `stock_transactions -> purchase_orders` | `fk_st_po` | `RESTRICT` | `CASCADE` | Links `PO_RECEIVE` movements to source PO |
| `audit_log -> users` | `fk_audit_changed_by` | `SET NULL` | `CASCADE` | Retains audit history even if user is removed |
