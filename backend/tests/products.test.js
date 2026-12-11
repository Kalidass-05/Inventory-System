const { app, db, request, loginAs, uniqueSuffix } = require('./helpers');

describe('Products & Categories API + Stored Procedures', () => {
  let adminHeaders;

  beforeAll(async () => {
    const admin = await loginAs('admin', 'Admin@123');
    adminHeaders = { Authorization: `Bearer ${admin.token}` };
  });

  afterAll(async () => {
    await db.closePool();
  });

  test('Category CRUD lifecycle and delete protection', async () => {
    const catName = `TestCat-${uniqueSuffix()}`;
    const createRes = await request(app)
      .post('/api/categories')
      .set(adminHeaders)
      .send({ category_name: catName, description: 'Temporary test category' });

    expect(createRes.status).toBe(201);
    const catId = createRes.body.data.category_id;

    const dupRes = await request(app)
      .post('/api/categories')
      .set(adminHeaders)
      .send({ category_name: catName });
    expect(dupRes.status).toBe(409);

    const updateRes = await request(app)
      .put(`/api/categories/${catId}`)
      .set(adminHeaders)
      .send({ category_name: `${catName}-Updated`, description: 'Updated' });
    expect(updateRes.status).toBe(200);

    // Delete category assigned to existing products should fail (category 1)
    const blockDel = await request(app).delete('/api/categories/1').set(adminHeaders);
    expect(blockDel.status).toBe(422);

    // Delete unused category succeeds
    const delRes = await request(app).delete(`/api/categories/${catId}`).set(adminHeaders);
    expect(delRes.status).toBe(200);
  });

  test('Product create with opening stock, duplicate SKU, update, and safe delete', async () => {
    const skuZero = `ZERO-${uniqueSuffix()}`;
    const createZero = await request(app)
      .post('/api/products')
      .set(adminHeaders)
      .send({
        sku: skuZero,
        product_name: 'Zero Stock Deletable Item',
        description: 'No transactions yet',
        category_id: 1,
        supplier_id: 1,
        unit_price: 49.99,
        opening_stock: 0,
        min_stock_level: 5,
      });

    expect(createZero.status).toBe(201);
    const zeroId = createZero.body.data.product_id;
    expect(Number(createZero.body.data.current_quantity)).toBe(0);

    // Duplicate SKU returns 409
    const dupRes = await request(app)
      .post('/api/products')
      .set(adminHeaders)
      .send({
        sku: skuZero,
        product_name: 'Duplicate SKU Item',
        category_id: 1,
        supplier_id: 1,
        unit_price: 19.99,
      });
    expect(dupRes.status).toBe(409);

    // Update product
    const updateRes = await request(app)
      .put(`/api/products/${zeroId}`)
      .set(adminHeaders)
      .send({
        sku: skuZero,
        product_name: 'Zero Stock Updated Item',
        category_id: 1,
        supplier_id: 1,
        unit_price: 59.99,
        min_stock_level: 8,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.product_name).toBe('Zero Stock Updated Item');

    // Safe delete succeeds when no transactions/POs reference it
    const delRes = await request(app).delete(`/api/products/${zeroId}`).set(adminHeaders);
    expect(delRes.status).toBe(200);

    // Create product WITH opening stock -> creates OPENING_STOCK ledger entry and blocks delete
    const skuWithStock = `OPEN-${uniqueSuffix()}`;
    const createOpen = await request(app)
      .post('/api/products')
      .set(adminHeaders)
      .send({
        sku: skuWithStock,
        product_name: 'Opened With Stock Item',
        category_id: 1,
        supplier_id: 1,
        unit_price: 120.0,
        opening_stock: 15,
        min_stock_level: 5,
      });
    expect(createOpen.status).toBe(201);
    const openId = createOpen.body.data.product_id;
    expect(Number(createOpen.body.data.current_quantity)).toBe(15);

    const historyRes = await request(app)
      .get(`/api/stock/history?product_id=${openId}`)
      .set(adminHeaders);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.items.length).toBe(1);
    expect(historyRes.body.data.items[0].transaction_type).toBe('OPENING_STOCK');

    // Deleting a product with stock transaction history is rejected
    const blockedDel = await request(app).delete(`/api/products/${openId}`).set(adminHeaders);
    expect(blockedDel.status).toBe(422);
  });

  test('Invalid product details return 400 validation errors', async () => {
    const res = await request(app)
      .post('/api/products')
      .set(adminHeaders)
      .send({
        sku: '',
        product_name: '',
        category_id: 1,
        supplier_id: 1,
        unit_price: -10,
        opening_stock: -5,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
  });

  test('Search products by SKU, name, and low-stock filter', async () => {
    const searchRes = await request(app)
      .get('/api/products?search=ELC-MON-001')
      .set(adminHeaders);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.items.some((p) => p.sku === 'ELC-MON-001')).toBe(true);

    const lowRes = await request(app)
      .get('/api/products?low_stock_only=true')
      .set(adminHeaders);
    expect(lowRes.status).toBe(200);
    for (const p of lowRes.body.data.items) {
      expect(Number(p.current_quantity)).toBeLessThanOrEqual(Number(p.min_stock_level));
    }
  });
});

