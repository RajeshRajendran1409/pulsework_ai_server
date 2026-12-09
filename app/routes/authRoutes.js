const express = require('express');
const { authenticate } = require('../middleware/auth');
const { signup, login, logout, me, updateMe } = require('../controllers/authController');

const router = express.Router();

router.post('/signup', signup);
router.post('/login', login);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, me);
router.patch('/me', authenticate, updateMe);

module.exports = router;
