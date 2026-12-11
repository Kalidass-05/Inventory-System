const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { AppError } = require('../utils/AppError');
const { getJwtSecret } = require('../middleware/auth');
const tokenBlacklist = require('../utils/tokenBlacklist');

const SALT_ROUNDS = 10;

async function login(username, password) {
  const rows = await db.query(
    `SELECT user_id, username, password_hash, full_name, email, role, is_active, created_at
       FROM users
      WHERE username = ?
      LIMIT 1`,
    [username.trim()]
  );

  if (!rows.length) {
    throw new AppError('Invalid username or password.', 401, 'INVALID_CREDENTIALS');
  }

  const user = rows[0];
  if (Number(user.is_active) !== 1) {
    throw new AppError('User account is deactivated. Contact an administrator.', 403, 'ACCOUNT_DISABLED');
  }

  const passwordValid = await bcrypt.compare(password, user.password_hash);
  if (!passwordValid) {
    throw new AppError('Invalid username or password.', 401, 'INVALID_CREDENTIALS');
  }

  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      user_id: user.user_id,
      username: user.username,
      role: user.role,
      jti,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );

  return {
    token,
    user: {
      user_id: user.user_id,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      is_active: Boolean(user.is_active),
    },
  };
}

function logout(authContext) {
  if (authContext && authContext.jti) {
    tokenBlacklist.revoke(authContext.jti, authContext.exp);
  }
}

async function listUsers() {
  return db.query(
    `SELECT user_id, username, full_name, email, role, is_active, created_at, updated_at
       FROM users
      ORDER BY user_id ASC`
  );
}

async function createUser({ username, password, full_name, email, role = 'STAFF' }) {
  const existing = await db.query(
    'SELECT user_id FROM users WHERE username = ? OR email = ? LIMIT 1',
    [username.trim(), email.trim().toLowerCase()]
  );
  if (existing.length) {
    throw new AppError('Username or email is already registered.', 409, 'DUPLICATE_USER');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const result = await db.query(
    `INSERT INTO users (username, password_hash, full_name, email, role, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [username.trim(), passwordHash, full_name.trim(), email.trim().toLowerCase(), role]
  );

  const created = await db.query(
    `SELECT user_id, username, full_name, email, role, is_active, created_at
       FROM users
      WHERE user_id = ?`,
    [result.insertId]
  );
  return created[0];
}

async function updateUser(userId, updates, actorUserId) {
  const rows = await db.query(
    'SELECT user_id, username, full_name, email, role, is_active FROM users WHERE user_id = ? LIMIT 1',
    [userId]
  );
  if (!rows.length) {
    throw new AppError('User not found.', 404, 'NOT_FOUND');
  }

  const current = rows[0];
  if (Number(userId) === Number(actorUserId) && updates.is_active === false) {
    throw new AppError('You cannot deactivate your own active account.', 422, 'BUSINESS_RULE_VIOLATION');
  }

  const nextFullName = updates.full_name !== undefined ? updates.full_name.trim() : current.full_name;
  const nextEmail = updates.email !== undefined ? updates.email.trim().toLowerCase() : current.email;
  const nextRole = updates.role !== undefined ? updates.role : current.role;
  const nextActive = updates.is_active !== undefined ? (updates.is_active ? 1 : 0) : current.is_active;

  await db.query(
    `UPDATE users
        SET full_name = ?, email = ?, role = ?, is_active = ?
      WHERE user_id = ?`,
    [nextFullName, nextEmail, nextRole, nextActive, userId]
  );

  const updated = await db.query(
    `SELECT user_id, username, full_name, email, role, is_active, created_at, updated_at
       FROM users
      WHERE user_id = ?`,
    [userId]
  );
  return updated[0];
}

async function changePassword(userId, currentPassword, newPassword) {
  const rows = await db.query(
    'SELECT user_id, password_hash FROM users WHERE user_id = ? LIMIT 1',
    [userId]
  );
  if (!rows.length) {
    throw new AppError('User not found.', 404, 'NOT_FOUND');
  }

  const valid = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!valid) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_PASSWORD');
  }

  const newHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await db.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [newHash, userId]);
}

module.exports = {
  login,
  logout,
  listUsers,
  createUser,
  updateUser,
  changePassword,
};

