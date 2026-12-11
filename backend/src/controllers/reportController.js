const reportService = require('../services/reportService');

async function inventoryReport(req, res, next) {
  try {
    const data = await reportService.getInventoryReport(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function lowStockReport(req, res, next) {
  try {
    const data = await reportService.getLowStockReport(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function stockMovementReport(req, res, next) {
  try {
    const data = await reportService.getStockMovementReport(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function valuationReport(req, res, next) {
  try {
    const data = await reportService.getValuationReport();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function supplierReport(req, res, next) {
  try {
    const data = await reportService.getSupplierPurchaseReport();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function purchaseOrderReport(req, res, next) {
  try {
    const data = await reportService.getPurchaseOrderReport(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

async function auditLogReport(req, res, next) {
  try {
    const data = await reportService.getAuditLogs(req.query.limit);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  inventoryReport,
  lowStockReport,
  stockMovementReport,
  valuationReport,
  supplierReport,
  purchaseOrderReport,
  auditLogReport,
};

