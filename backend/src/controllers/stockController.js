const stockService = require('../services/stockService');

async function stockIn(req, res, next) {
  try {
    const transaction = await stockService.stockIn(req.body, req.user.user_id);
    res.status(201).json({ success: true, data: transaction });
  } catch (err) {
    next(err);
  }
}

async function stockOut(req, res, next) {
  try {
    const transaction = await stockService.stockOut(req.body, req.user.user_id);
    res.status(201).json({ success: true, data: transaction });
  } catch (err) {
    next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    const result = await stockService.getStockHistory(req.query);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  stockIn,
  stockOut,
  getHistory,
};

