const { body, param, query } = require('express-validator');

const supplierIdValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid supplier ID is required.'),
];

const supplierBodyValidator = [
  body('supplier_name')
    .trim()
    .notEmpty()
    .withMessage('Supplier name is required.')
    .isLength({ max: 150 }),
  body('contact_person')
    .trim()
    .notEmpty()
    .withMessage('Contact person is required.')
    .isLength({ max: 120 }),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Valid supplier email is required.')
    .isLength({ max: 150 }),
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('Supplier phone is required.')
    .isLength({ max: 30 }),
  body('address')
    .trim()
    .notEmpty()
    .withMessage('Supplier address is required.')
    .isLength({ max: 500 }),
];

const searchSuppliersValidator = [
  query('search').optional().trim().isLength({ max: 150 }),
];

module.exports = {
  supplierIdValidator,
  supplierBodyValidator,
  searchSuppliersValidator,
};

