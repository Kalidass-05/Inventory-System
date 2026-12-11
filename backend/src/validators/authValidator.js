const { body, param } = require('express-validator');

const loginValidator = [
  body('username').trim().notEmpty().withMessage('Username is required.').isLength({ max: 50 }),
  body('password').notEmpty().withMessage('Password is required.'),
];

const createUserValidator = [
  body('username')
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Username must be between 3 and 50 characters.')
    .matches(/^[a-zA-Z0-9_.-]+$/)
    .withMessage('Username may only contain letters, numbers, underscores, dots, and hyphens.'),
  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be at least 8 characters long.'),
  body('full_name').trim().notEmpty().withMessage('Full name is required.').isLength({ max: 120 }),
  body('email').trim().isEmail().withMessage('A valid email address is required.').normalizeEmail(),
  body('role')
    .optional()
    .isIn(['ADMIN', 'STAFF'])
    .withMessage('Role must be ADMIN or STAFF.'),
];

const updateUserValidator = [
  param('id').isInt({ min: 1 }).withMessage('Valid user ID is required.'),
  body('full_name').optional().trim().notEmpty().withMessage('Full name cannot be empty.').isLength({ max: 120 }),
  body('email').optional().trim().isEmail().withMessage('Valid email is required.').normalizeEmail(),
  body('role').optional().isIn(['ADMIN', 'STAFF']).withMessage('Role must be ADMIN or STAFF.'),
  body('is_active').optional().isBoolean().withMessage('is_active must be boolean.'),
];

const changePasswordValidator = [
  body('current_password').notEmpty().withMessage('Current password is required.'),
  body('new_password')
    .isLength({ min: 8, max: 128 })
    .withMessage('New password must be at least 8 characters long.'),
];

module.exports = {
  loginValidator,
  createUserValidator,
  updateUserValidator,
  changePasswordValidator,
};

