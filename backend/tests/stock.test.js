const { app, db, request, loginAs, uniqueSuffix } = require('./helpers');

describe('Stock In / Out, Concurrency & Ledger Integrity', () => {
  let adminHeaders;
  let staffHeaders;
  let testProductId;

  beforeAll(async () => {
    const admin = await loginAs('admin', 'Admin@123');
    const staff = await loginAs('staff', 'Staff@123');
    adminHeaders = { Authorization: `Bearer ${admin.token}` };
    staffHeaders = { Authorization: `Bearer ${staff.token}` };

    const prodRes = await request(app)
      .post('/api/products')
      .set(adminHeaders)
      .send({
        sku: `STK-${uniqueSuffix()}`,
        product_name: 'Stock Concurrency Test Item',
        category_id: 1,
        supplier_id: 1,
        unit_price: 50.0,
        opening_stock: 10,
        min_stock_level: 3,
      });
    testProductId = prodRes.body.data.product_id;
  });

  afterAll(async () => {
    await db.closePool();
  });

  test('Stock In increases quantity and records exactly one STOCK_IN transaction', async () => {
    const res = await request(app)
      .post('/api/stock/in')
      .set(staffHeaders)
      .send({
        product_id: testProductId,
        quantity: 5,
        supplier_id: 1,
        reference_number: `IN-${uniqueSuffix()}`,
        notes: 'Test restock',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.transaction_type).toBe('STOCK_IN');
    expect(Number(res.body.data.quantity_before)).toBe(10);
    expect(Number(res.body.data.quantity_after)).toBe(15);
  });

  test('Stock Out decreases quantity and rejects insufficient or negative quantities', async () => {
    const outRes = await request(app)
      .post('/api/stock/out')
      .set(staffHeaders)
      .send({
        product_id: testProductId,
        quantity: 5,
        reason: 'Issued to testing department',
        reference_number: `OUT-${uniqueSuffix()}`,
      });
    expect(outRes.status).toBe(201);
    expect(Number(outRes.body.data.quantity_before)).toBe(15);
    expect(Number(outRes.body.data.quantity_after)).toBe(10);

    // Insufficient stock rejected with 422
    const overOut = await request(app)
      .post('/api/stock/out')
      .set(staffHeaders)
      .send({
        product_id: testProductId,
        quantity: 999,
        reason: 'Over-issuance attempt',
      });
    expect(overOut.status).toBe(422);

    // Negative quantity rejected with 400
    const negOut = await request(app)
      .post('/api/stock/out')
      .set(staffHeaders)
      .send({
        product_id: testProductId,
        quantity: -2,
        reason: 'Negative test',
      });
    expect(negOut.status).toBe(400);

    // Verify product still has exactly 10 units
    const prodCheck = await request(app).get(`/api/products/${testProductId}`).set(staffHeaders);
    expect(Number(prodCheck.body.data.current_quantity)).toBe(10);
  });

  test('Concurrent Stock Out requests cannot oversell (SELECT ... FOR UPDATE)', async () => {
    // Product currently has 10 units; fire 5 parallel requests of 3 units each.
    // Only 3 can succeed (3*3 = 9 units), leaving 1 unit; 2 must fail with 422.
    const attempts = Array.from({ length: 5 }, (_, idx) =>
      request(app)
        .post('/api/stock/out')
        .set(staffHeaders)
        .send({
          product_id: testProductId,
          quantity: 3,
          reason: `Concurrent batch #${idx + 1}`,
        })
    );

    const results = await Promise.all(attempts);
    const successes = results.filter((r) => r.status === 201);
    const rejected = results.filter((r) => r.status === 422);

    expect(successes.length).toBe(3);
    expect(rejected.length).toBe(2);

    const prodAfter = await request(app).get(`/api/products/${testProductId}`).set(staffHeaders);
    expect(Number(prodAfter.body.data.current_quantity)).toBe(1);
  });

  test('Direct stock manipulation is blocked and ledger stays 100% consistent', async () => {
    await expect(
      db.query('UPDATE products SET current_quantity = 999 WHERE product_id = ?', [testProductId])
    ).rejects.toThrow();

    await expect(
      db.query('DELETE FROM stock_transactions WHERE product_id = ?', [testProductId])
    ).rejects.toThrow();

    const rows = await db.query(`
      SELECT p.product_id, p.current_quantity,
        COALESCE(SUM(
          CASE
            WHEN st.transaction_type IN ('STOCK_IN', 'PO_RECEIVE', 'OPENING_STOCK') THEN st.quantity
            WHEN st.transaction_type = 'STOCK_OUT' THEN -st.quantity
            ELSE 0
          END
        ), 0) AS ledger_net
      FROM products p
      LEFT JOIN stock_transactions st ON st.product_id = p.product_id
      GROUP BY p.product_id, p.current_quantity
    `);

    for (const row of rows) {
      expect(Number(row.current_quantity)).toBe(Number(row.ledger_net));
    }
  });
});

