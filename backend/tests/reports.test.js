const { app, db, request, loginAs } = require('./helpers');

describe('Dashboard & Reports API', () => {
  let adminHeaders;

  beforeAll(async () => {
    const admin = await loginAs('admin', 'Admin@123');
    adminHeaders = { Authorization: `Bearer ${admin.token}` };
  });

  afterAll(async () => {
    await db.closePool();
  });

  test('Dashboard KPIs match live database calculations', async () => {
    const dashRes = await request(app).get('/api/dashboard').set(adminHeaders);
    expect(dashRes.status).toBe(200);
    const { kpis } = dashRes.body.data;

    const [actual] = await db.query(`
      SELECT
        COUNT(*) AS total_products,
        COALESCE(SUM(current_quantity), 0) AS total_stock_units,
        CAST(COALESCE(SUM(current_quantity * unit_price), 0) AS DECIMAL(14, 2)) AS inventory_value,
        SUM(CASE WHEN current_quantity <= min_stock_level THEN 1 ELSE 0 END) AS low_stock_products
      FROM products
    `);

    expect(Number(kpis.total_products)).toBe(Number(actual.total_products));
    expect(Number(kpis.total_stock_units)).toBe(Number(actual.total_stock_units));
    expect(Number(kpis.inventory_value)).toBeCloseTo(Number(actual.inventory_value), 2);
    expect(Number(kpis.low_stock_products)).toBe(Number(actual.low_stock_products));
  });

  test('Inventory, Low-Stock, Valuation, Movement, Supplier, PO & Audit reports return valid data', async () => {
    const invRes = await request(app).get('/api/reports/inventory').set(adminHeaders);
    expect(invRes.status).toBe(200);
    expect(Array.isArray(invRes.body.data.items)).toBe(true);
    expect(Number(invRes.body.data.summary.total_products)).toBe(invRes.body.data.items.length);

    const lowRes = await request(app).get('/api/reports/low-stock').set(adminHeaders);
    expect(lowRes.status).toBe(200);
    for (const item of lowRes.body.data) {
      expect(Number(item.current_quantity)).toBeLessThanOrEqual(Number(item.min_stock_level));
    }

    const valRes = await request(app).get('/api/reports/valuation').set(adminHeaders);
    expect(valRes.status).toBe(200);
    expect(Array.isArray(valRes.body.data.categories)).toBe(true);

    const movRes = await request(app)
      .get('/api/reports/stock-movement?transaction_type=STOCK_OUT')
      .set(adminHeaders);
    expect(movRes.status).toBe(200);
    for (const tx of movRes.body.data.transactions) {
      expect(tx.transaction_type).toBe('STOCK_OUT');
    }

    const supRes = await request(app).get('/api/reports/suppliers').set(adminHeaders);
    expect(supRes.status).toBe(200);
    expect(supRes.body.data.length).toBeGreaterThanOrEqual(4);

    const poRes = await request(app).get('/api/reports/purchase-orders').set(adminHeaders);
    expect(poRes.status).toBe(200);
    expect(Array.isArray(poRes.body.data)).toBe(true);

    const auditRes = await request(app).get('/api/reports/audit-logs?limit=10').set(adminHeaders);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThan(0);
  });
});

