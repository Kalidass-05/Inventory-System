const { body, param, query } = require('express-validator');

const productIdValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid product ID is required.'),
];

const createProductValidator = [
  body('sku')
    .trim()
    .notEmpty()
    .withMessage('SKU is required.')
    .isLength({ max: 64 })
    .withMessage('SKU must not exceed 64 characters.'),
  body('product_name')
    .trim()
    .notEmpty()
    .withMessage('Product name is required.')
    .isLength({ max: 180 })
    .withMessage('Product name must not exceed 180 characters.'),
  body('description').optional({ nullable: true }).trim(),
  body('image_url')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isURL({ require_protocol: true })
    .withMessage('Image URL must be a valid URL.'),
  body('category_id').isInt({ min: 1 }).withMessage('Valid category_id is required.'),
  body('supplier_id').isInt({ min: 1 }).withMessage('Valid supplier_id is required.'),
  body('unit_price').isFloat({ min: 0 }).withMessage('Unit price must be 0 or greater.'),
  body('opening_stock')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Opening stock must be a non-negative integer.'),
  body('min_stock_level')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Minimum stock level must be a non-negative integer.'),
];

const updateProductValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid product ID is required.'),
  body('sku')
    .trim()
    .notEmpty()
    .withMessage('SKU is required.')
    .isLength({ max: 64 })
    .withMessage('SKU must not exceed 64 characters.'),
  body('product_name')
    .trim()
    .notEmpty()
    .withMessage('Product name is required.')
    .isLength({ max: 180 })
    .withMessage('Product name must not exceed 180 characters.'),
  body('description').optional({ nullable: true }).trim(),
  body('image_url')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isURL({ require_protocol: true })
    .withMessage('Image URL must be a valid URL.'),
  body('category_id').isInt({ min: 1 }).withMessage('Valid category_id is required.'),
  body('supplier_id').isInt({ min: 1 }).withMessage('Valid supplier_id is required.'),
  body('unit_price').isFloat({ min: 0 }).withMessage('Unit price must be 0 or greater.'),
  body('min_stock_level')
    .isInt({ min: 0 })
    .withMessage('Minimum stock level must be a non-negative integer.'),
];

const searchProductsValidator = [
  query('search').optional().trim().isLength({ max: 180 }),
  query('category_id').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('low_stock_only').optional({ checkFalsy: true }).isIn(['true', 'false', '1', '0']),
  query('page').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('limit').optional({ checkFalsy: true }).isInt({ min: 1, max: 200 }),
];

module.exports = {
  productIdValidator,
  createProductValidator,
  updateProductValidator,
  searchProductsValidator,
};

