const express = require('express');
const { authenticate } = require('../middleware/auth');
const { listActivities, getAnalytics } = require('../controllers/workspaceController');

const router = express.Router();

router.use(authenticate);

router.get('/activities', listActivities);
router.get('/analytics', getAnalytics);

module.exports = router;
