const db = require('../config/database');

async function getInventoryReport({ category_id, supplier_id } = {}) {
  const [items, summaryRows] = await db.callProcedure('sp_get_inventory_report', [
    category_id ? Number(category_id) : null,
    supplier_id ? Number(supplier_id) : null,
  ]);
  return {
    items: items || [],
    summary: (summaryRows && summaryRows[0]) || {
      total_products: 0,
      total_units: 0,
      total_valuation: '0.00',
      low_stock_count: 0,
    },
  };
}

async function getLowStockReport({ category_id, supplier_id } = {}) {
  const [items] = await db.callProcedure('sp_get_low_stock_report', [
    category_id ? Number(category_id) : null,
    supplier_id ? Number(supplier_id) : null,
  ]);
  return items || [];
}

async function getStockMovementReport({
  start_date,
  end_date,
  product_id,
  category_id,
  supplier_id,
  transaction_type,
} = {}) {
  const [transactions, dailySeries] = await db.callProcedure('sp_get_stock_movement_report', [
    start_date || null,
    end_date || null,
    product_id ? Number(product_id) : null,
    category_id ? Number(category_id) : null,
    supplier_id ? Number(supplier_id) : null,
    transaction_type || null,
  ]);
  return {
    transactions: transactions || [],
    dailySummary: dailySeries || [],
  };
}

async function getValuationReport() {
  const [categories, kpis] = await Promise.all([
    db.query('SELECT * FROM vw_inventory_valuation ORDER BY total_valuation DESC'),
    db.query('SELECT * FROM vw_dashboard_kpis'),
  ]);
  return {
    categories,
    totals: kpis[0] || {},
  };
}

async function getSupplierPurchaseReport() {
  return db.query('SELECT * FROM vw_supplier_purchase_summary ORDER BY total_spend DESC, supplier_name ASC');
}

async function getPurchaseOrderReport({ start_date, end_date, supplier_id, status } = {}) {
  const conditions = [];
  const params = [];

  if (start_date) {
    conditions.push('po.order_date >= ?');
    params.push(start_date);
  }
  if (end_date) {
    conditions.push('po.order_date <= ?');
    params.push(end_date);
  }
  if (supplier_id) {
    conditions.push('po.supplier_id = ?');
    params.push(Number(supplier_id));
  }
  if (status) {
    conditions.push('po.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.query(
    `SELECT
       po.po_id,
       po.po_number,
       po.supplier_id,
       s.supplier_name,
       po.status,
       po.order_date,
       po.expected_date,
       po.total_amount,
       COUNT(poi.po_item_id) AS item_count,
       COALESCE(SUM(poi.ordered_quantity), 0) AS ordered_quantity,
       COALESCE(SUM(poi.received_quantity), 0) AS received_quantity,
       COALESCE(SUM(poi.ordered_quantity - poi.received_quantity), 0) AS remaining_quantity
     FROM purchase_orders po
     JOIN suppliers s ON s.supplier_id = po.supplier_id
     LEFT JOIN purchase_order_items poi ON poi.po_id = po.po_id
     ${whereClause}
     GROUP BY
       po.po_id, po.po_number, po.supplier_id, s.supplier_name,
       po.status, po.order_date, po.expected_date, po.total_amount
     ORDER BY po.order_date DESC, po.po_id DESC`,
    params
  );
}

async function getAuditLogs(limit = 50) {
  const safeLimit = Math.min(200, Math.max(1, Math.trunc(Number(limit)) || 50));
  return db.query(
    `SELECT al.*, u.username AS changed_by_username, u.full_name AS changed_by_name
       FROM audit_log al
       LEFT JOIN users u ON u.user_id = al.changed_by
      ORDER BY al.changed_at DESC, al.audit_id DESC
      LIMIT ${safeLimit}`
  );
}

module.exports = {
  getInventoryReport,
  getLowStockReport,
  getStockMovementReport,
  getValuationReport,
  getSupplierPurchaseReport,
  getPurchaseOrderReport,
  getAuditLogs,
};
