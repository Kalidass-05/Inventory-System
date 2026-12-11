const purchaseOrderService = require('../services/purchaseOrderService');

async function listPurchaseOrders(req, res, next) {
  try {
    const orders = await purchaseOrderService.listPurchaseOrders(req.query);
    res.json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
}

async function getPurchaseOrder(req, res, next) {
  try {
    const order = await purchaseOrderService.getPurchaseOrderById(req.params.id);
    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}

async function createPurchaseOrder(req, res, next) {
  try {
    const created = await purchaseOrderService.createPurchaseOrder(req.body, req.user.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

async function updatePurchaseOrder(req, res, next) {
  try {
    const updated = await purchaseOrderService.updatePurchaseOrder(
      req.params.id,
      req.body,
      req.user.user_id
    );
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

async function receivePurchaseOrder(req, res, next) {
  try {
    const received = await purchaseOrderService.receivePurchaseOrder(
      req.params.id,
      req.body,
      req.user.user_id
    );
    res.json({ success: true, data: received });
  } catch (err) {
    next(err);
  }
}

async function cancelPurchaseOrder(req, res, next) {
  try {
    const cancelled = await purchaseOrderService.cancelPurchaseOrder(
      req.params.id,
      req.body,
      req.user.user_id
    );
    res.json({ success: true, data: cancelled });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPurchaseOrders,
  getPurchaseOrder,
  createPurchaseOrder,
  updatePurchaseOrder,
  receivePurchaseOrder,
  cancelPurchaseOrder,
};

