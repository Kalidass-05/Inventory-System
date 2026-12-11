const { body, query } = require('express-validator');

const stockInValidator = [
  body('product_id').isInt({ min: 1 }).withMessage('Valid product_id is required.'),
  body('quantity').isInt({ min: 1 }).withMessage('Quantity must be a positive integer.'),
  body('supplier_id').optional({ nullable: true, checkFalsy: true }).isInt({ min: 1 }),
  body('reference_number').optional({ nullable: true }).trim().isLength({ max: 100 }),
  body('notes').optional({ nullable: true }).trim(),
];

const stockOutValidator = [
  body('product_id').isInt({ min: 1 }).withMessage('Valid product_id is required.'),
  body('quantity').isInt({ min: 1 }).withMessage('Quantity must be a positive integer.'),
  body('reason')
    .trim()
    .notEmpty()
    .withMessage('Reason is required for Stock Out.')
    .isLength({ max: 255 }),
  body('reference_number').optional({ nullable: true }).trim().isLength({ max: 100 }),
  body('notes').optional({ nullable: true }).trim(),
];

const stockHistoryValidator = [
  query('product_id').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('transaction_type')
    .optional({ checkFalsy: true })
    .isIn(['STOCK_IN', 'STOCK_OUT', 'PO_RECEIVE', 'OPENING_STOCK']),
  query('supplier_id').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('start_date').optional({ checkFalsy: true }).isISO8601(),
  query('end_date').optional({ checkFalsy: true }).isISO8601(),
  query('page').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('limit').optional({ checkFalsy: true }).isInt({ min: 1, max: 500 }),
];

module.exports = {
  stockInValidator,
  stockOutValidator,
  stockHistoryValidator,
};

