const path = require('path');
const mysql = require('mysql2/promise');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const isTestEnv = process.env.NODE_ENV === 'test';
const dbName = isTestEnv
  ? process.env.TEST_DB_NAME || 'stockflow_test_db'
  : process.env.DB_NAME || 'stockflow_db';

if (process.env.DB_USER === 'root') {
  console.warn(
    '[StockFlow Security Warning] DB_USER is set to root. Use a dedicated least-privilege MySQL user (e.g. stockflow_app).'
  );
}

const poolConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: dbName,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 15),
  queueLimit: 0,
  decimalNumbers: false,
  dateStrings: false,
  ...(process.env.DB_SSL !== 'false'
    ? { ssl: { rejectUnauthorized: false } }
    : {}),
};

const pool = mysql.createPool(poolConfig);

/**
 * Executes a parameterized SQL statement against the pool.
 */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/**
 * Calls a MySQL stored procedure using parameterized placeholders.
 * Filters out the final OkPacket metadata object returned by mysql2.
 */
async function callProcedure(procName, params = []) {
  const placeholders = params.map(() => '?').join(', ');
  const sql = `CALL ${procName}(${placeholders})`;
  const [results] = await pool.query(sql, params);
  if (Array.isArray(results)) {
    return results.filter((entry) => Array.isArray(entry));
  }
  return results;
}

/**
 * Executes a callback inside an explicit MySQL connection transaction.
 */
async function withTransaction(callback) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function testConnection() {
  const conn = await pool.getConnection();
  try {
    await conn.ping();
    return { database: dbName, user: process.env.DB_USER };
  } finally {
    conn.release();
  }
}

async function closePool() {
  await pool.end();
}

module.exports = {
  pool,
  dbName,
  query,
  callProcedure,
  withTransaction,
  testConnection,
  closePool,
};

