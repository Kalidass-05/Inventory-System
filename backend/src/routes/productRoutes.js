const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  productIdValidator,
  createProductValidator,
  updateProductValidator,
  searchProductsValidator,
} = require('../validators/productValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', searchProductsValidator, validate, productController.listProducts);
router.get('/low-stock', productController.getLowStock);
router.get('/:id', productIdValidator, validate, productController.getProduct);
router.post('/', authorize('ADMIN'), createProductValidator, validate, productController.createProduct);
router.put('/:id', authorize('ADMIN'), updateProductValidator, validate, productController.updateProduct);
router.delete('/:id', authorize('ADMIN'), productIdValidator, validate, productController.deleteProduct);

module.exports = router;

