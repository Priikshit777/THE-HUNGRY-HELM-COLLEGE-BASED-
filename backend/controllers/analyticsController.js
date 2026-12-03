/**
 * Analytics Controller
 * Handles nutrition analytics and summary endpoints
 */

const Order = require('../models/Order');
const Outlet = require('../models/Outlet');

/**
 * GET /api/analytics/nutrition/summary
 * Get nutrition summary for the authenticated student
 * Query params: period=today|week|month
 */
exports.getNutritionSummary = async (req, res, next) => {
  try {
    const period = req.query.period || 'today';
    const studentId = req.user._id;

    // Calculate date range
    const now = new Date();
    let startOfPeriod;

    switch (period) {
      case 'today':
        startOfPeriod = new Date(now);
        startOfPeriod.setHours(0, 0, 0, 0);
        break;
      case 'week':
        startOfPeriod = new Date(now);
        startOfPeriod.setDate(now.getDate() - 6);
        startOfPeriod.setHours(0, 0, 0, 0);
        break;
      case 'month':
        startOfPeriod = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      default:
        startOfPeriod = new Date(now);
        startOfPeriod.setHours(0, 0, 0, 0);
    }

    // Fetch paid orders for the student in the period
    const orders = await Order.find({
      student: studentId,
      paymentStatus: 'paid',
      createdAt: { $gte: startOfPeriod }
    }).populate('student', 'name email').sort('-createdAt');

    if (orders.length === 0) {
      return res.json({
        success: true,
        summary: {
          totalCalories: 0,
          totalProtein: 0,
          totalCarbs: 0,
          totalFat: 0,
          totalOrders: 0,
          mostOrderedFood: null,
          favoriteOutlet: null,
          orderHistory: []
        }
      });
    }

    // Calculate nutrition totals
    let totalCalories = 0;
    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFat = 0;

    // Track food frequency
    const foodFrequency = {};
    const outletFrequency = {};

    orders.forEach(order => {
      order.items.forEach(item => {
        const qty = item.qty || 1;
        // Use nutrition data if available, otherwise estimate
        const calories = item.caloriesKcal || estimateCalories(item);
        const protein = item.proteinGrams || estimateProtein(item);
        const carbs = item.carbohydratesGrams || estimateCarbs(item);
        const fat = item.fatGrams || estimateFat(item);

        totalCalories += calories * qty;
        totalProtein += protein * qty;
        totalCarbs += carbs * qty;
        totalFat += fat * qty;

        // Track frequency
        const key = item.name;
        if (!foodFrequency[key]) {
          foodFrequency[key] = { name: item.name, count: 0, outletName: order.outletName };
        }
        foodFrequency[key].count += qty;

        // Track outlet frequency
        const outletKey = order.outletName;
        if (!outletFrequency[outletKey]) {
          outletFrequency[outletKey] = { name: order.outletName, count: 0 };
        }
        outletFrequency[outletKey].count += qty;
      });
    });

    // Find most ordered food
    const mostOrdered = Object.values(foodFrequency)
      .sort((a, b) => b.count - a.count)[0];

    // Find favorite outlet
    const favorite = Object.values(outletFrequency)
      .sort((a, b) => b.count - a.count)[0];

    // Build order history with nutrition
    const orderHistory = orders.map(order => ({
      _id: order._id,
      displayId: order.displayId,
      outletName: order.outletName,
      createdAt: order.createdAt,
      total: order.total,
      items: order.items.map(item => ({
        name: item.name,
        qty: item.qty,
        price: item.price,
        caloriesKcal: item.caloriesKcal,
        proteinGrams: item.proteinGrams,
        carbohydratesGrams: item.carbohydratesGrams,
        fatGrams: item.fatGrams
      }))
    }));

    res.json({
      success: true,
      summary: {
        totalCalories: Math.round(totalCalories),
        totalProtein: Math.round(totalProtein),
        totalCarbs: Math.round(totalCarbs),
        totalFat: Math.round(totalFat),
        totalOrders: orders.length,
        mostOrderedFood: mostOrdered?.name || null,
        favoriteOutlet: favorite?.name || null,
        orderHistory
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/nutrition
 * Get detailed nutrition breakdown for a specific order
 */
exports.getOrderNutrition = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('student', 'name email');
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Students can only see their own orders
    if (req.user.role === 'student' && order.student._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const nutrition = order.items.map(item => ({
      name: item.name,
      qty: item.qty,
      price: item.price,
      caloriesKcal: item.caloriesKcal,
      proteinGrams: item.proteinGrams,
      carbohydratesGrams: item.carbohydratesGrams,
      fatGrams: item.fatGrams,
      servingSizeGrams: item.servingSizeGrams,
      fiberGrams: item.fiberGrams,
      sugarGrams: item.sugarGrams,
      sodiumMg: item.sodiumMg,
      nutritionConfidence: item.nutritionConfidence
    }));

    const totals = nutrition.reduce((acc, item) => {
      const qty = item.qty || 1;
      acc.calories += (item.caloriesKcal || 0) * qty;
      acc.protein += (item.proteinGrams || 0) * qty;
      acc.carbs += (item.carbohydratesGrams || 0) * qty;
      acc.fat += (item.fatGrams || 0) * qty;
      return acc;
    }, { calories: 0, protein: 0, carbs: 0, fat: 0 });

    res.json({
      success: true,
      nutrition: {
        items: nutrition,
        totals: {
          calories: Math.round(totals.calories),
          protein: Math.round(totals.protein),
          carbs: Math.round(totals.carbs),
          fat: Math.round(totals.fat)
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

// Helper functions for estimating nutrition when not available
function estimateCalories(item) {
  // Rough estimates based on category and dietary type
  if (item.caloriesKcal) return item.caloriesKcal;
  const base = {
    'Mains': item.isVeg ? 250 : 350,
    'Rice': 300,
    'Breads': 150,
    'Noodles': 350,
    'Dosas': 200,
    'Tiffin': 150,
    'Burgers': 400,
    'Wraps': 350,
    'Sandwiches': 300,
    'Snacks': 200,
    'Sides': 250,
    'Drinks': 100,
    'Soups': 150,
    'Cold Drinks': 150
  };
  return base[item.category] || 250;
}

function estimateProtein(item) {
  if (item.proteinGrams) return item.proteinGrams;
  const base = {
    'Mains': item.isVeg ? 10 : 25,
    'Rice': 8,
    'Breads': 5,
    'Noodles': 12,
    'Dosas': 6,
    'Tiffin': 8,
    'Burgers': item.isVeg ? 10 : 25,
    'Wraps': item.isVeg ? 12 : 20,
    'Sandwiches': 15,
    'Snacks': 4,
    'Sides': 6,
    'Drinks': 3,
    'Soups': 5,
    'Cold Drinks': 5
  };
  return base[item.category] || 10;
}

function estimateCarbs(item) {
  if (item.carbohydratesGrams) return item.carbohydratesGrams;
  const base = {
    'Mains': 30,
    'Rice': 55,
    'Breads': 30,
    'Noodles': 50,
    'Dosas': 35,
    'Tiffin': 30,
    'Burgers': 45,
    'Wraps': 40,
    'Sandwiches': 35,
    'Snacks': 25,
    'Sides': 30,
    'Drinks': 15,
    'Soups': 20,
    'Cold Drinks': 25
  };
  return base[item.category] || 30;
}

function estimateFat(item) {
  if (item.fatGrams) return item.fatGrams;
  const base = {
    'Mains': item.isVeg ? 12 : 18,
    'Rice': 8,
    'Breads': 5,
    'Noodles': 12,
    'Dosas': 6,
    'Tiffin': 5,
    'Burgers': 20,
    'Wraps': 15,
    'Sandwiches': 14,
    'Snacks': 10,
    'Sides': 14,
    'Drinks': 3,
    'Soups': 5,
    'Cold Drinks': 5
  };
  return base[item.category] || 10;
}