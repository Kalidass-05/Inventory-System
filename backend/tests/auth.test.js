const { app, db, request, loginAs, uniqueSuffix } = require('./helpers');

describe('Authentication, Logout & RBAC', () => {
  afterAll(async () => {
    await db.closePool();
  });

  test('Valid admin login returns JWT and omits password_hash', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'Admin@123' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.username).toBe('admin');
    expect(res.body.data.user.role).toBe('ADMIN');
    expect(res.body.data.user.password_hash).toBeUndefined();
  });

  test('Valid staff login returns JWT with STAFF role', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'staff', password: 'Staff@123' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('STAFF');
  });

  test('Invalid username or incorrect password returns 401', async () => {
    const badUser = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nonexistent_user', password: 'Password123!' });
    expect(badUser.status).toBe(401);

    const badPass = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'WrongPassword!' });
    expect(badPass.status).toBe(401);
  });

  test('Unauthorized requests without or with invalid token return 401', async () => {
    const noToken = await request(app).get('/api/products');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/products')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);
  });

  test('Logout revokes JWT token so subsequent calls are rejected', async () => {
    const auth = await loginAs('admin', 'Admin@123');

    const meBefore = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${auth.token}`);
    expect(meBefore.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${auth.token}`);
    expect(logoutRes.status).toBe(200);

    const meAfter = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${auth.token}`);
    expect(meAfter.status).toBe(401);
  });

  test('STAFF role is restricted from admin-only endpoints', async () => {
    const staff = await loginAs('staff', 'Staff@123');
    const headers = { Authorization: `Bearer ${staff.token}` };

    const createProd = await request(app)
      .post('/api/products')
      .set(headers)
      .send({
        sku: `DENY-${uniqueSuffix()}`,
        product_name: 'Denied Product',
        category_id: 1,
        supplier_id: 1,
        unit_price: 10,
      });
    expect(createProd.status).toBe(403);

    const listPOs = await request(app).get('/api/purchase-orders').set(headers);
    expect(listPOs.status).toBe(403);

    const invReport = await request(app).get('/api/reports/inventory').set(headers);
    expect(invReport.status).toBe(403);

    const usersList = await request(app).get('/api/users').set(headers);
    expect(usersList.status).toBe(403);

    // STAFF CAN view products and dashboard
    const viewProducts = await request(app).get('/api/products').set(headers);
    expect(viewProducts.status).toBe(200);

    const viewDash = await request(app).get('/api/dashboard').set(headers);
    expect(viewDash.status).toBe(200);
  });

  test('ADMIN can create, duplicate-check, and toggle user active status', async () => {
    const admin = await loginAs('admin', 'Admin@123');
    const headers = { Authorization: `Bearer ${admin.token}` };
    const suffix = uniqueSuffix();
    const username = `user_${suffix}`;

    const createRes = await request(app)
      .post('/api/users')
      .set(headers)
      .send({
        username,
        password: 'TestUser@123',
        full_name: 'Temp Staff Member',
        email: `${username}@stockflow.local`,
        role: 'STAFF',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.password_hash).toBeUndefined();

    // Duplicate check
    const dupRes = await request(app)
      .post('/api/users')
      .set(headers)
      .send({
        username,
        password: 'TestUser@123',
        full_name: 'Temp Staff Member',
        email: `${username}@stockflow.local`,
        role: 'STAFF',
      });
    expect(dupRes.status).toBe(409);

    // Deactivate user
    const userId = createRes.body.data.user_id;
    const disableRes = await request(app)
      .patch(`/api/users/${userId}`)
      .set(headers)
      .send({ is_active: false });
    expect(disableRes.status).toBe(200);

    const loginDisabled = await request(app)
      .post('/api/auth/login')
      .send({ username, password: 'TestUser@123' });
    expect(loginDisabled.status).toBe(403);
  });
});

