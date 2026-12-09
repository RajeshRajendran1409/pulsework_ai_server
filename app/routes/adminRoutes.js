const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/requireRole');
const { ROLES } = require('../config/constants');
const { listUsers, updateUserRole } = require('../controllers/adminController');

const router = express.Router();

router.use(authenticate, requireRole(ROLES.ADMIN));

router.get('/users', listUsers);
router.patch('/users/:id/role', updateUserRole);

module.exports = router;
