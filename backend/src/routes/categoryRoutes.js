const express = require('express');
const categoryController = require('../controllers/categoryController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { categoryIdValidator, categoryBodyValidator } = require('../validators/categoryValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', categoryController.listCategories);
router.post('/', authorize('ADMIN'), categoryBodyValidator, validate, categoryController.createCategory);
router.put(
  '/:id',
  authorize('ADMIN'),
  categoryIdValidator,
  categoryBodyValidator,
  validate,
  categoryController.updateCategory
);
router.delete('/:id', authorize('ADMIN'), categoryIdValidator, validate, categoryController.deleteCategory);

module.exports = router;

