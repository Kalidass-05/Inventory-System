const { app, db, request, loginAs, uniqueSuffix } = require('./helpers');

describe('Purchase Orders Lifecycle & Receiving Rules', () => {
  let adminHeaders;
  let productA;
  let productB;

  beforeAll(async () => {
    const admin = await loginAs('admin', 'Admin@123');
    adminHeaders = { Authorization: `Bearer ${admin.token}` };

    const resA = await request(app)
      .post('/api/products')
      .set(adminHeaders)
      .send({
        sku: `POA-${uniqueSuffix()}`,
        product_name: 'PO Test Product A',
        category_id: 1,
        supplier_id: 1,
        unit_price: 100.0,
        opening_stock: 5,
        min_stock_level: 2,
      });
    productA = resA.body.data;

    const resB = await request(app)
      .post('/api/products')
      .set(adminHeaders)
      .send({
        sku: `POB-${uniqueSuffix()}`,
        product_name: 'PO Test Product B',
        category_id: 1,
        supplier_id: 1,
        unit_price: 50.0,
        opening_stock: 2,
        min_stock_level: 2,
      });
    productB = resB.body.data;
  });

  afterAll(async () => {
    await db.closePool();
  });

  test('Create PO does NOT increase stock; partial & full receiving updates stock properly', async () => {
    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set(adminHeaders)
      .send({
        supplier_id: 1,
        order_date: '2026-12-10',
        expected_date: '2026-12-17',
        notes: 'Integration test PO',
        items: [
          { product_id: productA.product_id, ordered_quantity: 10, unit_cost: 80.0 },
          { product_id: productB.product_id, ordered_quantity: 6, unit_cost: 40.0 },
        ],
      });

    expect(createRes.status).toBe(201);
    const po = createRes.body.data;
    expect(po.status).toBe('PENDING');
    expect(Number(po.total_amount)).toBe(1040.0);
    expect(po.items.length).toBe(2);

    // Stock must remain unchanged after PO creation
    const checkABefore = await request(app)
      .get(`/api/products/${productA.product_id}`)
      .set(adminHeaders);
    expect(Number(checkABefore.body.data.current_quantity)).toBe(5);

    const itemA = po.items.find((i) => i.product_id === productA.product_id);
    const itemB = po.items.find((i) => i.product_id === productB.product_id);

    // Update PENDING PO (change itemA qty from 10 to 12)
    const updateRes = await request(app)
      .put(`/api/purchase-orders/${po.po_id}`)
      .set(adminHeaders)
      .send({
        supplier_id: 1,
        order_date: '2026-12-10',
        expected_date: '2026-12-18',
        notes: 'Updated test PO',
        items: [
          { product_id: productA.product_id, ordered_quantity: 12, unit_cost: 80.0 },
          { product_id: productB.product_id, ordered_quantity: 6, unit_cost: 40.0 },
        ],
      });
    expect(updateRes.status).toBe(200);
    expect(Number(updateRes.body.data.total_amount)).toBe(1200.0);

    const updatedItemA = updateRes.body.data.items.find((i) => i.product_id === productA.product_id);
    const updatedItemB = updateRes.body.data.items.find((i) => i.product_id === productB.product_id);

    // Partial receive: 4 of itemA
    const partialRes = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/receive`)
      .set(adminHeaders)
      .send({
        reference_number: `GRN-${uniqueSuffix()}`,
        notes: 'Partial shipment',
        items: [{ po_item_id: updatedItemA.po_item_id, receive_quantity: 4 }],
      });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.data.status).toBe('PARTIALLY_RECEIVED');

    const checkAAfterPartial = await request(app)
      .get(`/api/products/${productA.product_id}`)
      .set(adminHeaders);
    expect(Number(checkAAfterPartial.body.data.current_quantity)).toBe(9); // 5 + 4

    // Prevent over-receiving (remaining for itemA is 8; try 9)
    const overReceiveRes = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/receive`)
      .set(adminHeaders)
      .send({
        items: [{ po_item_id: updatedItemA.po_item_id, receive_quantity: 9 }],
      });
    expect(overReceiveRes.status).toBe(422);

    // Prevent cancelling a partially received PO
    const cancelPartial = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/cancel`)
      .set(adminHeaders)
      .send({ reason: 'Should fail' });
    expect(cancelPartial.status).toBe(422);

    // Complete remaining receiving (8 of itemA, 6 of itemB)
    const completeRes = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/receive`)
      .set(adminHeaders)
      .send({
        reference_number: `GRN-FINAL-${uniqueSuffix()}`,
        items: [
          { po_item_id: updatedItemA.po_item_id, receive_quantity: 8 },
          { po_item_id: updatedItemB.po_item_id, receive_quantity: 6 },
        ],
      });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe('RECEIVED');

    const checkAAfterFull = await request(app)
      .get(`/api/products/${productA.product_id}`)
      .set(adminHeaders);
    const checkBAfterFull = await request(app)
      .get(`/api/products/${productB.product_id}`)
      .set(adminHeaders);
    expect(Number(checkAAfterFull.body.data.current_quantity)).toBe(17); // 5 + 12
    expect(Number(checkBAfterFull.body.data.current_quantity)).toBe(8); // 2 + 6

    // Prevent duplicate receiving on already RECEIVED PO
    const dupReceive = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/receive`)
      .set(adminHeaders)
      .send({
        items: [{ po_item_id: updatedItemA.po_item_id, receive_quantity: 1 }],
      });
    expect(dupReceive.status).toBe(422);
  });

  test('Cancel PENDING PO and reject receiving a cancelled PO', async () => {
    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set(adminHeaders)
      .send({
        supplier_id: 1,
        order_date: '2026-12-10',
        items: [{ product_id: productA.product_id, ordered_quantity: 5, unit_cost: 75.0 }],
      });
    const po = createRes.body.data;

    const cancelRes = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/cancel`)
      .set(adminHeaders)
      .send({ reason: 'Supplier out of stock' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');

    const recvCancelled = await request(app)
      .post(`/api/purchase-orders/${po.po_id}/receive`)
      .set(adminHeaders)
      .send({
        items: [{ po_item_id: po.items[0].po_item_id, receive_quantity: 1 }],
      });
    expect(recvCancelled.status).toBe(422);
  });
});

