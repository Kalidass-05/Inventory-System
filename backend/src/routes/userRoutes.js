const express = require('express');
const authController = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createUserValidator, updateUserValidator } = require('../validators/authValidator');

const router = express.Router();

router.use(authenticate, authorize('ADMIN'));

router.get('/', authController.listUsers);
router.post('/', createUserValidator, validate, authController.createUser);
router.patch('/:id', updateUserValidator, validate, authController.updateUser);

module.exports = router;

