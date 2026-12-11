const db = require('../config/database');

async function searchProducts({ search, category_id, low_stock_only, page = 1, limit = 20 }) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 20));
  const offset = (pageNum - 1) * limitNum;
  const lowStockFlag = low_stock_only === 'true' || low_stock_only === '1' || low_stock_only === true ? 1 : 0;

  const [countRows, productRows] = await db.callProcedure('sp_search_products', [
    search || null,
    category_id ? Number(category_id) : null,
    lowStockFlag,
    limitNum,
    offset,
  ]);

  const total = countRows && countRows[0] ? Number(countRows[0].total_count) : 0;
  return {
    items: productRows || [],
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  };
}

async function getProductById(productId) {
  const [rows] = await db.callProcedure('sp_get_product', [Number(productId)]);
  return rows[0];
}

async function getLowStockProducts() {
  return db.query('SELECT * FROM vw_low_stock_products ORDER BY current_quantity ASC, shortage_quantity DESC');
}

async function addProduct(payload, userId) {
  const [rows] = await db.callProcedure('sp_add_product', [
    payload.sku,
    payload.product_name,
    payload.description || null,
    payload.image_url || null,
    Number(payload.category_id),
    Number(payload.supplier_id),
    Number(payload.unit_price),
    payload.opening_stock !== undefined ? Number(payload.opening_stock) : 0,
    payload.min_stock_level !== undefined ? Number(payload.min_stock_level) : 10,
    Number(userId),
  ]);
  return rows[0];
}

async function updateProduct(productId, payload, userId) {
  const [rows] = await db.callProcedure('sp_update_product', [
    Number(productId),
    payload.sku,
    payload.product_name,
    payload.description || null,
    payload.image_url || null,
    Number(payload.category_id),
    Number(payload.supplier_id),
    Number(payload.unit_price),
    Number(payload.min_stock_level),
    Number(userId),
  ]);
  return rows[0];
}

async function deleteProduct(productId, userId) {
  const [rows] = await db.callProcedure('sp_delete_product', [Number(productId), Number(userId)]);
  return rows[0];
}

module.exports = {
  searchProducts,
  getProductById,
  getLowStockProducts,
  addProduct,
  updateProduct,
  deleteProduct,
};

