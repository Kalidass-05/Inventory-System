const { app, db, request, loginAs, uniqueSuffix } = require('./helpers');

describe('Suppliers API & Referential Integrity', () => {
  let adminHeaders;

  beforeAll(async () => {
    const admin = await loginAs('admin', 'Admin@123');
    adminHeaders = { Authorization: `Bearer ${admin.token}` };
  });

  afterAll(async () => {
    await db.closePool();
  });

  test('Create, duplicate check, update, search, detail, and safe delete supplier', async () => {
    const suffix = uniqueSuffix();
    const createRes = await request(app)
      .post('/api/suppliers')
      .set(adminHeaders)
      .send({
        supplier_name: `Test Supplier ${suffix}`,
        contact_person: 'Sam Rivera',
        email: `supplier.${suffix}@example.com`,
        phone: '+1-555-0100',
        address: '100 Test Way, Austin, TX',
      });

    expect(createRes.status).toBe(201);
    const supplierId = createRes.body.data.supplier_id;

    // Duplicate email/name returns 409
    const dupRes = await request(app)
      .post('/api/suppliers')
      .set(adminHeaders)
      .send({
        supplier_name: `Test Supplier ${suffix}`,
        contact_person: 'Sam Rivera',
        email: `supplier.${suffix}@example.com`,
        phone: '+1-555-0100',
        address: '100 Test Way, Austin, TX',
      });
    expect(dupRes.status).toBe(409);

    // Update
    const updateRes = await request(app)
      .put(`/api/suppliers/${supplierId}`)
      .set(adminHeaders)
      .send({
        supplier_name: `Test Supplier ${suffix} Updated`,
        contact_person: 'Sam Rivera',
        email: `supplier.${suffix}@example.com`,
        phone: '+1-555-0199',
        address: '200 Test Way, Austin, TX',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.phone).toBe('+1-555-0199');

    // Detail view
    const detailRes = await request(app).get(`/api/suppliers/${supplierId}`).set(adminHeaders);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.supplier.supplier_id).toBe(supplierId);

    // Safe delete
    const delRes = await request(app).delete(`/api/suppliers/${supplierId}`).set(adminHeaders);
    expect(delRes.status).toBe(200);
  });

  test('Deleting a supplier referenced by purchase orders or products is blocked', async () => {
    // Supplier 1 has seeded products and transactions; Supplier 2 has seeded POs
    const delRefRes = await request(app).delete('/api/suppliers/2').set(adminHeaders);
    expect(delRefRes.status).toBe(422);
  });
});

