const { query } = require('express-validator');

const reportFilterValidator = [
  query('start_date').optional({ checkFalsy: true }).isISO8601(),
  query('end_date').optional({ checkFalsy: true }).isISO8601(),
  query('product_id').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('category_id').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('supplier_id').optional({ checkFalsy: true }).isInt({ min: 1 }),
  query('transaction_type')
    .optional({ checkFalsy: true })
    .isIn(['STOCK_IN', 'STOCK_OUT', 'PO_RECEIVE', 'OPENING_STOCK']),
  query('status')
    .optional({ checkFalsy: true })
    .isIn(['PENDING', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED']),
];

module.exports = {
  reportFilterValidator,
};

