const { validationResult } = require('express-validator');
const { AppError } = require('../utils/AppError');

function validate(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array().map((item) => ({
      field: item.path,
      message: item.msg,
    }));
    return next(new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors));
  }
  return next();
}

module.exports = validate;

