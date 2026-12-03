const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const { getNutritionSummary, getOrderNutrition } = require('../controllers/analyticsController');

// GET /api/analytics/nutrition/summary — Student nutrition summary
// Query: ?period=today|week|month
router.get('/nutrition/summary', protect, authorize('student'), getNutritionSummary);

// GET /api/analytics/nutrition/order/:id — Detailed nutrition for a specific order
router.get('/nutrition/order/:id', protect, getOrderNutrition);

module.exports = router;