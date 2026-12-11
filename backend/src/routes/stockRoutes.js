const express = require('express');
const stockController = require('../controllers/stockController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { stockInValidator, stockOutValidator, stockHistoryValidator } = require('../validators/stockValidator');

const router = express.Router();

router.use(authenticate, authorize('ADMIN', 'STAFF'));

router.post('/in', stockInValidator, validate, stockController.stockIn);
router.post('/out', stockOutValidator, validate, stockController.stockOut);
router.get('/history', stockHistoryValidator, validate, stockController.getHistory);

module.exports = router;

