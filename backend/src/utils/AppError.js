class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Translates MySQL SQLSTATE and error codes into safe HTTP errors
 * without leaking SQL statements, credentials, or internal schemas.
 */
function mapDatabaseError(err) {
  if (err instanceof AppError) {
    return err;
  }

  const sqlState = err && err.sqlState;
  const errno = err && err.errno;
  const code = err && err.code;
  const msg = (err && err.sqlMessage) || 'Database operation could not be completed.';

  if (sqlState === '45001') {
    return new AppError(msg, 400, 'VALIDATION_ERROR');
  }
  if (sqlState === '45002') {
    return new AppError(msg, 404, 'NOT_FOUND');
  }
  if (sqlState === '45003' || code === 'ER_DUP_ENTRY' || errno === 1062) {
    return new AppError(
      sqlState === '45003' ? msg : 'A record with this unique value already exists.',
      409,
      'DUPLICATE_ENTRY'
    );
  }
  if (sqlState === '45004') {
    return new AppError(msg, 422, 'BUSINESS_RULE_VIOLATION');
  }
  if (sqlState === '45000') {
    return new AppError(msg, 422, 'DATABASE_POLICY_VIOLATION');
  }
  if (code === 'ER_NO_REFERENCED_ROW_2' || errno === 1452) {
    return new AppError('Referenced record does not exist.', 400, 'INVALID_REFERENCE');
  }
  if (code === 'ER_ROW_IS_REFERENCED_2' || errno === 1451) {
    return new AppError(
      'Cannot delete record because dependent records exist.',
      422,
      'REFERENCED_RESOURCE'
    );
  }
  if (code === 'ER_CHECK_CONSTRAINT_VIOLATED' || errno === 3819) {
    return new AppError('Input violates database integrity constraint.', 400, 'CONSTRAINT_VIOLATION');
  }
  if (code === 'ER_TABLEACCESS_DENIED_ERROR' || errno === 1142) {
    return new AppError('Database action not permitted for application role.', 403, 'DB_ACCESS_DENIED');
  }

  return new AppError('An unexpected server error occurred.', 500, 'INTERNAL_ERROR');
}

module.exports = {
  AppError,
  mapDatabaseError,
};

