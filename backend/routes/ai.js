const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const { processMessage, clearSession, getSessionInfo } = require('../services/ai/conversationManager');
const { getRecommendations, getBestValueAnalysis, compareMenuItems } = require('../services/ai/foodRecommendationEngine');
const { aiProvider } = require('../services/ai/aiProvider');

// Rate limiting for AI endpoints (simple in-memory)
const aiRateLimit = new Map();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const RATE_LIMIT_MAX = 30; // 30 requests per minute

function checkRateLimit(ip) {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW;

  if (!aiRateLimit.has(ip)) {
    aiRateLimit.set(ip, []);
  }

  const requests = aiRateLimit.get(ip).filter(t => t > windowStart);
  if (requests.length >= RATE_LIMIT_MAX) {
    return false;
  }

  requests.push(now);
  aiRateLimit.set(ip, requests);
  return true;
}

// Rate limit middleware
const aiRateLimiter = (req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress;
  if (!checkRateLimit(ip)) {
    return res.status(429).json({
      success: false,
      message: 'Too many AI requests. Please wait a moment.'
    });
  }
  next();
};

// POST /api/ai/chat — Main chat endpoint for HELM AI
router.post('/chat', protect, authorize('student'), aiRateLimiter, async (req, res, next) => {
  try {
    const { message, sessionId } = req.body;

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ success: false, message: 'Message is required' });
    }

    if (message.length > 1000) {
      return res.status(400).json({ success: false, message: 'Message too long (max 1000 characters)' });
    }

    // Generate or use provided session ID
    const sid = sessionId || `chat_${req.user._id}_${Date.now()}`;

    const result = await processMessage(sid, message.trim(), req.user._id);

    res.json({
      success: true,
      sessionId: result.sessionId,
      response: result.response,
      preferences: result.preferences,
      recommendations: result.recommendations || [],
      comparison: result.comparison || null,
      cart: result.cart || null,
      cartConflict: result.cartConflict || null,
      intent: result.intent || 'recommendation',
      provider: aiProvider.getProviderInfo()
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/chat/clear — Clear conversation session
router.post('/chat/clear', protect, authorize('student'), async (req, res, next) => {
  try {
    const { sessionId } = req.body;
    if (sessionId) {
      clearSession(sessionId);
    }
    res.json({ success: true, message: 'Conversation cleared' });
  } catch (err) {
    next(err);
  }
});

// GET /api/ai/chat/session/:sessionId — Get session info
router.get('/chat/session/:sessionId', protect, authorize('student'), async (req, res, next) => {
  try {
    const info = getSessionInfo(req.params.sessionId);
    if (!info) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }
    res.json({ success: true, session: info });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/recommendations — Structured recommendation search (non-conversational)
router.post('/recommendations', protect, authorize('student'), aiRateLimiter, async (req, res, next) => {
  try {
    const preferences = req.body;

    // Validate preferences structure
    const allowedFields = [
      'maxBudget', 'minBudget', 'spiceLevel', 'sweetnessLevel', 'dietaryType',
      'excludedAllergens', 'tasteTags', 'foodTags', 'minProtein', 'maxCalories',
      'outletId', 'category', 'availabilityRequired', 'goal', 'strictCalories',
      'requireVerifiedIngredients'
    ];

    const validated = {};
    for (const field of allowedFields) {
      if (preferences[field] !== undefined) {
        validated[field] = preferences[field];
      }
    }

    // Ensure availability required by default
    if (validated.availabilityRequired === undefined) {
      validated.availabilityRequired = true;
    }

    const limit = Math.min(Math.max(parseInt(preferences.limit) || 10, 1), 25);
    const result = await getRecommendations(validated, { limit, includeCombinations: !!validated.maxBudget });

    res.json({
      success: true,
      recommendations: result.recommendations,
      combinations: result.combinations,
      totalMatches: result.totalMatches,
      skippedForMissingCalories: result.skippedForMissingCalories || 0,
      appliedPreferences: result.appliedPreferences
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/compare — Compare up to 3 menu items side-by-side
router.post('/compare', protect, authorize('student'), aiRateLimiter, async (req, res, next) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length < 1 || items.length > 3) {
      return res.status(400).json({
        success: false,
        message: 'Provide an array of 1 to 3 menu item IDs or names to compare'
      });
    }

    const comparison = await compareMenuItems(items);
    if (comparison.error && (!comparison.items || comparison.items.length === 0)) {
      return res.status(404).json({ success: false, message: comparison.error, comparison });
    }

    res.json({ success: true, comparison });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/best-value — Best Value Finder endpoint
router.post('/best-value', protect, authorize('student'), aiRateLimiter, async (req, res, next) => {
  try {
    const { budget } = req.body;

    if (!budget || typeof budget !== 'number' || budget <= 0) {
      return res.status(400).json({ success: false, message: 'Valid budget (number) is required' });
    }

    if (budget > 5000) {
      return res.status(400).json({ success: false, message: 'Budget too high (max ₹5000)' });
    }

    const analysis = await getBestValueAnalysis(budget);

    if (analysis.error) {
      return res.json({ success: true, analysis: { error: analysis.error } });
    }

    res.json({ success: true, analysis });
  } catch (err) {
    next(err);
  }
});

// GET /api/ai/provider — Get AI provider status
router.get('/provider', protect, authorize('student'), (req, res) => {
  res.json({ success: true, provider: aiProvider.getProviderInfo() });
});

// GET /api/ai/suggested-prompts — Get suggested prompts for the chat UI
router.get('/suggested-prompts', (req, res) => {
  const prompts = [
    { text: 'Something spicy 🌶️', category: 'taste' },
    { text: 'Something sweet 🍫', category: 'taste' },
    { text: 'High protein 💪', category: 'nutrition' },
    { text: 'Healthy food 🥗', category: 'nutrition' },
    { text: 'Under ₹100 💰', category: 'budget' },
    { text: 'Something filling 🍔', category: 'foodTag' },
    { text: 'Vegetarian without peanuts 🌱', category: 'dietary' },
    { text: 'Crispy and cheesy 🧀', category: 'taste' },
    { text: 'Low calorie but tasty 📉', category: 'nutrition' },
    { text: 'Best meal for ₹150 🎯', category: 'bestValue' }
  ];
  res.json({ success: true, prompts });
});

module.exports = router;