const db = require('../config/database');

async function getDashboardSummary() {
  const [kpiRows, categoryStock, lowStockItems, pendingOrders, recentTransactions, movementSeries] =
    await Promise.all([
      db.query('SELECT * FROM vw_dashboard_kpis'),
      db.query('SELECT * FROM vw_stock_by_category'),
      db.query('SELECT * FROM vw_low_stock_products ORDER BY current_quantity ASC, shortage_quantity DESC LIMIT 8'),
      db.query('SELECT * FROM vw_pending_purchase_orders ORDER BY order_date DESC, po_id DESC LIMIT 6'),
      db.query('SELECT * FROM vw_stock_movement ORDER BY transaction_date DESC, transaction_id DESC LIMIT 10'),
      db.query(
        `SELECT
           DATE_FORMAT(DATE(transaction_date), '%Y-%m-%d') AS movement_date,
           SUM(CASE WHEN transaction_type IN ('STOCK_IN', 'PO_RECEIVE', 'OPENING_STOCK') THEN quantity ELSE 0 END) AS stock_in,
           SUM(CASE WHEN transaction_type = 'STOCK_OUT' THEN quantity ELSE 0 END) AS stock_out
         FROM stock_transactions
         WHERE transaction_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
         GROUP BY DATE_FORMAT(DATE(transaction_date), '%Y-%m-%d')
         ORDER BY movement_date ASC`
      ),
    ]);

  return {
    kpis: kpiRows[0] || {
      total_products: 0,
      total_stock_units: 0,
      inventory_value: '0.00',
      low_stock_products: 0,
      out_of_stock_products: 0,
      total_suppliers: 0,
      total_categories: 0,
      pending_purchase_orders: 0,
    },
    stockByCategory: categoryStock,
    lowStockAlerts: lowStockItems,
    recentPurchaseOrders: pendingOrders,
    recentTransactions,
    stockMovementChart: movementSeries,
  };
}

module.exports = {
  getDashboardSummary,
};
