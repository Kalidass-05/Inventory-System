const { mapDatabaseError } = require('../utils/AppError');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: `Endpoint ${req.method} ${req.originalUrl} was not found.`,
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const mapped = mapDatabaseError(err);

  if (mapped.statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(`[StockFlow Error] ${err.code || err.name}: ${err.message}`);
  }

  const payload = {
    success: false,
    code: mapped.code || 'INTERNAL_ERROR',
    message: mapped.message || 'An unexpected server error occurred.',
  };

  if (mapped.errors) {
    payload.errors = mapped.errors;
  }

  res.status(mapped.statusCode || 500).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

