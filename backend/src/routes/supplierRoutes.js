const express = require('express');
const supplierController = require('../controllers/supplierController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  supplierIdValidator,
  supplierBodyValidator,
  searchSuppliersValidator,
} = require('../validators/supplierValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', searchSuppliersValidator, validate, supplierController.listSuppliers);
router.get('/:id', supplierIdValidator, validate, supplierController.getSupplier);
router.post('/', authorize('ADMIN'), supplierBodyValidator, validate, supplierController.createSupplier);
router.put(
  '/:id',
  authorize('ADMIN'),
  supplierIdValidator,
  supplierBodyValidator,
  validate,
  supplierController.updateSupplier
);
router.delete('/:id', authorize('ADMIN'), supplierIdValidator, validate, supplierController.deleteSupplier);

module.exports = router;

