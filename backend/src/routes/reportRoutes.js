const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { reportFilterValidator } = require('../validators/reportValidator');

const router = express.Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/inventory', reportFilterValidator, validate, reportController.inventoryReport);
router.get('/low-stock', reportFilterValidator, validate, reportController.lowStockReport);
router.get('/stock-movement', reportFilterValidator, validate, reportController.stockMovementReport);
router.get('/valuation', reportController.valuationReport);
router.get('/suppliers', reportController.supplierReport);
router.get('/purchase-orders', reportFilterValidator, validate, reportController.purchaseOrderReport);
router.get('/audit-logs', reportController.auditLogReport);

module.exports = router;

