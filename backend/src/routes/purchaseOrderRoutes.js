const express = require('express');
const purchaseOrderController = require('../controllers/purchaseOrderController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  poIdValidator,
  createOrUpdatePoValidator,
  receivePoValidator,
  cancelPoValidator,
  listPoValidator,
} = require('../validators/purchaseOrderValidator');

const router = express.Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/', listPoValidator, validate, purchaseOrderController.listPurchaseOrders);
router.get('/:id', poIdValidator, validate, purchaseOrderController.getPurchaseOrder);
router.post('/', createOrUpdatePoValidator, validate, purchaseOrderController.createPurchaseOrder);
router.put('/:id', poIdValidator, createOrUpdatePoValidator, validate, purchaseOrderController.updatePurchaseOrder);
router.post('/:id/receive', receivePoValidator, validate, purchaseOrderController.receivePurchaseOrder);
router.post('/:id/cancel', cancelPoValidator, validate, purchaseOrderController.cancelPurchaseOrder);

module.exports = router;

