const { body, param } = require('express-validator');

const categoryIdValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid category ID is required.'),
];

const categoryBodyValidator = [
  body('category_name')
    .trim()
    .notEmpty()
    .withMessage('Category name is required.')
    .isLength({ max: 100 })
    .withMessage('Category name must not exceed 100 characters.'),
  body('description')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description must not exceed 500 characters.'),
];

module.exports = {
  categoryIdValidator,
  categoryBodyValidator,
};

