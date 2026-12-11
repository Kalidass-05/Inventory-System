const { body, param, query } = require('express-validator');

const poIdValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid purchase order ID is required.'),
];

const createOrUpdatePoValidator = [
  body('supplier_id').isInt({ min: 1 }).withMessage('Valid supplier_id is required.'),
  body('order_date').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid order_date is required.'),
  body('expected_date').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid expected_date is required.'),
  body('notes').optional({ nullable: true }).trim(),
  body('items').isArray({ min: 1 }).withMessage('Purchase order must include at least one item.'),
  body('items.*.product_id').isInt({ min: 1 }).withMessage('Each item must specify a valid product_id.'),
  body('items.*.ordered_quantity').isInt({ min: 1 }).withMessage('Each item ordered_quantity must be at least 1.'),
  body('items.*.unit_cost').isFloat({ min: 0 }).withMessage('Each item unit_cost must be 0 or greater.'),
];

const receivePoValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid purchase order ID is required.'),
  body('reference_number').optional({ nullable: true }).trim().isLength({ max: 100 }),
  body('notes').optional({ nullable: true }).trim(),
  body('items').isArray({ min: 1 }).withMessage('At least one received item is required.'),
  body('items.*.po_item_id').isInt({ min: 1 }).withMessage('Each received item must specify a valid po_item_id.'),
  body('items.*.receive_quantity').isInt({ min: 1 }).withMessage('receive_quantity must be a positive integer.'),
];

const cancelPoValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid purchase order ID is required.'),
  body('reason').optional({ nullable: true }).trim().isLength({ max: 500 }),
];

const listPoValidator = [
  query('status')
    .optional({ checkFalsy: true })
    .isIn(['PENDING', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED']),
  query('supplier_id').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('search').optional().trim().isLength({ max: 100 }),
];

module.exports = {
  poIdValidator,
  createOrUpdatePoValidator,
  receivePoValidator,
  cancelPoValidator,
  listPoValidator,
};

