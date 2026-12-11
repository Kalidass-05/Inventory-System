const db = require('../config/database');

async function stockIn({ product_id, quantity, supplier_id, reference_number, notes }, userId) {
  const [rows] = await db.callProcedure('sp_stock_in', [
    Number(product_id),
    Number(quantity),
    supplier_id ? Number(supplier_id) : null,
    reference_number || null,
    notes || null,
    Number(userId),
  ]);
  return rows[0];
}

async function stockOut({ product_id, quantity, reason, reference_number, notes }, userId) {
  const [rows] = await db.callProcedure('sp_stock_out', [
    Number(product_id),
    Number(quantity),
    reason,
    reference_number || null,
    notes || null,
    Number(userId),
  ]);
  return rows[0];
}

async function getStockHistory({
  product_id,
  transaction_type,
  supplier_id,
  start_date,
  end_date,
  page = 1,
  limit = 50,
}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(500, Math.max(1, Number(limit) || 50));
  const offset = (pageNum - 1) * limitNum;

  const [countRows, rows] = await db.callProcedure('sp_get_stock_history', [
    product_id ? Number(product_id) : null,
    transaction_type || null,
    supplier_id ? Number(supplier_id) : null,
    start_date || null,
    end_date || null,
    limitNum,
    offset,
  ]);

  const total = countRows && countRows[0] ? Number(countRows[0].total_count) : 0;
  return {
    items: rows || [],
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  };
}

module.exports = {
  stockIn,
  stockOut,
  getStockHistory,
};

