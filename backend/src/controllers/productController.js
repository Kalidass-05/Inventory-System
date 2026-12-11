const productService = require('../services/productService');

async function listProducts(req, res, next) {
  try {
    const result = await productService.searchProducts(req.query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function getLowStock(req, res, next) {
  try {
    const items = await productService.getLowStockProducts();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

async function getProduct(req, res, next) {
  try {
    const product = await productService.getProductById(req.params.id);
    res.json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
}

async function createProduct(req, res, next) {
  try {
    const created = await productService.addProduct(req.body, req.user.user_id);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    const updated = await productService.updateProduct(req.params.id, req.body, req.user.user_id);
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

async function deleteProduct(req, res, next) {
  try {
    const deleted = await productService.deleteProduct(req.params.id, req.user.user_id);
    res.json({ success: true, data: deleted, message: 'Product deleted successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProducts,
  getLowStock,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
};

