const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/database');

async function loginAs(username, password) {
  const res = await request(app).post('/api/auth/login').send({ username, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${username}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.data;
}

function uniqueSuffix() {
  return `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

module.exports = {
  app,
  db,
  request,
  loginAs,
  uniqueSuffix,
};

