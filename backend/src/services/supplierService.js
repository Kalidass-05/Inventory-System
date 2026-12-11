const db = require('../config/database');
const { AppError } = require('../utils/AppError');

async function getSuppliers(search = null) {
  const [rows] = await db.callProcedure('sp_get_suppliers', [search || null]);
  return rows;
}

async function getSupplierById(supplierId) {
  const summaryRows = await db.query(
    'SELECT * FROM vw_supplier_purchase_summary WHERE supplier_id = ? LIMIT 1',
    [Number(supplierId)]
  );
  if (!summaryRows.length) {
    throw new AppError('Supplier not found.', 404, 'NOT_FOUND');
  }

  const [purchaseOrders, products] = await Promise.all([
    db.query(
      `SELECT po.*, u.full_name AS created_by_name
         FROM purchase_orders po
         JOIN users u ON u.user_id = po.created_by
        WHERE po.supplier_id = ?
        ORDER BY po.order_date DESC, po.po_id DESC`,
      [Number(supplierId)]
    ),
    db.query(
      'SELECT * FROM vw_inventory_summary WHERE supplier_id = ? ORDER BY product_name ASC',
      [Number(supplierId)]
    ),
  ]);

  return {
    supplier: summaryRows[0],
    purchaseOrders,
    products,
  };
}

async function addSupplier(payload) {
  const [rows] = await db.callProcedure('sp_add_supplier', [
    payload.supplier_name,
    payload.contact_person,
    payload.email,
    payload.phone,
    payload.address,
  ]);
  return rows[0];
}

async function updateSupplier(supplierId, payload) {
  const [rows] = await db.callProcedure('sp_update_supplier', [
    Number(supplierId),
    payload.supplier_name,
    payload.contact_person,
    payload.email,
    payload.phone,
    payload.address,
  ]);
  return rows[0];
}

async function deleteSupplier(supplierId) {
  const [rows] = await db.callProcedure('sp_delete_supplier', [Number(supplierId)]);
  return rows[0];
}

module.exports = {
  getSuppliers,
  getSupplierById,
  addSupplier,
  updateSupplier,
  deleteSupplier,
};

