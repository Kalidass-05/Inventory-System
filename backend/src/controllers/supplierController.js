const supplierService = require('../services/supplierService');

async function listSuppliers(req, res, next) {
  try {
    const suppliers = await supplierService.getSuppliers(req.query.search);
    res.json({ success: true, data: suppliers });
  } catch (err) {
    next(err);
  }
}

async function getSupplier(req, res, next) {
  try {
    const detail = await supplierService.getSupplierById(req.params.id);
    res.json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
}

async function createSupplier(req, res, next) {
  try {
    const created = await supplierService.addSupplier(req.body);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

async function updateSupplier(req, res, next) {
  try {
    const updated = await supplierService.updateSupplier(req.params.id, req.body);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

async function deleteSupplier(req, res, next) {
  try {
    const deleted = await supplierService.deleteSupplier(req.params.id);
    res.json({ success: true, data: deleted, message: 'Supplier deleted successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listSuppliers,
  getSupplier,
  createSupplier,
  updateSupplier,
  deleteSupplier,
};

