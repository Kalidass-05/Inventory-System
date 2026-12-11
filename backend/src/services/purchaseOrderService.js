const db = require('../config/database');
const { AppError } = require('../utils/AppError');

async function listPurchaseOrders({ status, supplier_id, search } = {}) {
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('po.status = ?');
    params.push(status);
  }
  if (supplier_id) {
    conditions.push('po.supplier_id = ?');
    params.push(Number(supplier_id));
  }
  if (search && search.trim()) {
    conditions.push('(po.po_number LIKE ? OR s.supplier_name LIKE ?)');
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern);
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
       po.notes,
       po.created_by,
       u.full_name AS created_by_name,
       COUNT(poi.po_item_id) AS item_count,
       COALESCE(SUM(poi.ordered_quantity), 0) AS total_ordered_qty,
       COALESCE(SUM(poi.received_quantity), 0) AS total_received_qty,
       COALESCE(SUM(poi.ordered_quantity - poi.received_quantity), 0) AS total_remaining_qty,
       po.created_at,
       po.updated_at
     FROM purchase_orders po
     JOIN suppliers s ON s.supplier_id = po.supplier_id
     JOIN users u ON u.user_id = po.created_by
     LEFT JOIN purchase_order_items poi ON poi.po_id = po.po_id
     ${whereClause}
     GROUP BY
       po.po_id, po.po_number, po.supplier_id, s.supplier_name, po.status,
       po.order_date, po.expected_date, po.total_amount, po.notes,
       po.created_by, u.full_name, po.created_at, po.updated_at
     ORDER BY po.created_at DESC, po.po_id DESC`,
    params
  );
}

async function getPurchaseOrderById(poId) {
  const headers = await db.query(
    `SELECT po.*, s.supplier_name, s.contact_person, s.email AS supplier_email, s.phone AS supplier_phone,
            u.full_name AS created_by_name
       FROM purchase_orders po
       JOIN suppliers s ON s.supplier_id = po.supplier_id
       JOIN users u ON u.user_id = po.created_by
      WHERE po.po_id = ?
      LIMIT 1`,
    [Number(poId)]
  );

  if (!headers.length) {
    throw new AppError('Purchase order not found.', 404, 'NOT_FOUND');
  }

  const items = await db.query(
    `SELECT
       poi.*,
       (poi.ordered_quantity - poi.received_quantity) AS remaining_quantity,
       p.sku,
       p.product_name,
       p.current_quantity
     FROM purchase_order_items poi
     JOIN products p ON p.product_id = poi.product_id
     WHERE poi.po_id = ?
     ORDER BY poi.po_item_id ASC`,
    [Number(poId)]
  );

  return {
    ...headers[0],
    items,
  };
}

async function createPurchaseOrder({ supplier_id, order_date, expected_date, notes, items }, userId) {
  const normalizedItems = items.map((item) => ({
    product_id: Number(item.product_id),
    ordered_quantity: Number(item.ordered_quantity),
    unit_cost: Number(item.unit_cost),
  }));

  const [headerRows, itemRows] = await db.callProcedure('sp_create_purchase_order', [
    Number(supplier_id),
    order_date || null,
    expected_date || null,
    notes || null,
    JSON.stringify(normalizedItems),
    Number(userId),
  ]);

  return {
    ...headerRows[0],
    items: itemRows || [],
  };
}

async function updatePurchaseOrder(poId, { supplier_id, order_date, expected_date, notes, items }, userId) {
  const normalizedItems = items.map((item) => ({
    product_id: Number(item.product_id),
    ordered_quantity: Number(item.ordered_quantity),
    unit_cost: Number(item.unit_cost),
  }));

  const [headerRows, itemRows] = await db.callProcedure('sp_update_purchase_order', [
    Number(poId),
    Number(supplier_id),
    order_date || null,
    expected_date || null,
    notes || null,
    JSON.stringify(normalizedItems),
    Number(userId),
  ]);

  return {
    ...headerRows[0],
    items: itemRows || [],
  };
}

async function receivePurchaseOrder(poId, { items, reference_number, notes }, userId) {
  const normalizedItems = items.map((item) => ({
    po_item_id: Number(item.po_item_id),
    receive_quantity: Number(item.receive_quantity),
  }));

  const [headerRows, itemRows] = await db.callProcedure('sp_receive_purchase_order', [
    Number(poId),
    JSON.stringify(normalizedItems),
    reference_number || null,
    notes || null,
    Number(userId),
  ]);

  return {
    ...headerRows[0],
    items: itemRows || [],
  };
}

async function cancelPurchaseOrder(poId, { reason }, userId) {
  const [headerRows] = await db.callProcedure('sp_cancel_purchase_order', [
    Number(poId),
    reason || null,
    Number(userId),
  ]);
  return getPurchaseOrderById(headerRows[0].po_id);
}

module.exports = {
  listPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  receivePurchaseOrder,
  cancelPurchaseOrder,
};

