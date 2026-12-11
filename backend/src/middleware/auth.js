const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { AppError } = require('../utils/AppError');
const tokenBlacklist = require('../utils/tokenBlacklist');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new AppError('Server authentication is not properly configured.', 500, 'AUTH_CONFIG_ERROR');
  }
  return secret;
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token is required.', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication token is required.', 401, 'UNAUTHORIZED');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch (err) {
      const message =
        err.name === 'TokenExpiredError'
          ? 'Session has expired. Please log in again.'
          : 'Invalid authentication token.';
      throw new AppError(message, 401, 'INVALID_TOKEN');
    }

    if (decoded.jti && tokenBlacklist.isRevoked(decoded.jti)) {
      throw new AppError('Token has been logged out. Please log in again.', 401, 'TOKEN_REVOKED');
    }

    const users = await db.query(
      'SELECT user_id, username, full_name, email, role, is_active FROM users WHERE user_id = ? LIMIT 1',
      [decoded.user_id]
    );

    if (!users.length || Number(users[0].is_active) !== 1) {
      throw new AppError('User account is inactive or no longer exists.', 401, 'ACCOUNT_INACTIVE');
    }

    req.user = users[0];
    req.auth = {
      token,
      jti: decoded.jti,
      exp: decoded.exp,
    };
    next();
  } catch (err) {
    next(err);
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          'You do not have permission to perform this action.',
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorize,
  getJwtSecret,
};

