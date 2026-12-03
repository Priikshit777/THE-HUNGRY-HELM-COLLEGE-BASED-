/**
 * Conversation Manager for HELM AI
 * Handles session-based conversation context, preference accumulation, and history
 */

const { aiProvider } = require('./aiProvider');
const { buildExtractionPrompt, buildRecommendationPrompt, buildBestValuePrompt } = require('./promptBuilder');
const { getRecommendations, getBestValueAnalysis, compareMenuItems } = require('./foodRecommendationEngine');
const Outlet = require('../../models/Outlet');
const { getModelInfo } = require('../mlService');
const {
  getUserCart,
  addItemToCart,
  updateCartItemQty,
  clearUserCart
} = require('../cartService');

// In-memory session store (replace with Redis in production)
const sessions = new Map();

const SESSION_TTL = 30 * 60 * 1000; // 30 minutes

/**
 * Get or create a conversation session
 */
function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      id: sessionId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      history: [],
      lastRecommendations: [],
      lastComparison: null,
      lastDiscussedDish: null,
      pendingCartConflict: null,
      accumulatedPreferences: {
        maxBudget: null,
        minBudget: null,
        spiceLevel: null,
        sweetnessLevel: null,
        dietaryType: null,
        excludedAllergens: [],
        tasteTags: [],
        foodTags: [],
        minProtein: null,
        maxCalories: null,
        goal: null,
        outletId: null,
        category: null,
        availabilityRequired: true
      }
    });
  }

  const session = sessions.get(sessionId);
  session.updatedAt = Date.now();
  return session;
}

/**
 * Clean up expired sessions
 */
function cleanupSessions() {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.updatedAt > SESSION_TTL) {
      sessions.delete(id);
    }
  }
}

// Run cleanup every 10 minutes without holding Jest event loop open
const cleanupTimer = setInterval(cleanupSessions, 10 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

/**
 * Merge new preferences with accumulated preferences
 * New explicit preferences override old ones
 */
function mergePreferences(accumulated, extracted) {
  const merged = { ...accumulated };

  // Budget: use most restrictive (lower max, higher min)
  if (extracted.maxBudget !== null && extracted.maxBudget !== undefined) {
    if (merged.maxBudget === null || extracted.maxBudget < merged.maxBudget) {
      merged.maxBudget = extracted.maxBudget;
    }
  }
  if (extracted.minBudget !== null && extracted.minBudget !== undefined) {
    if (merged.minBudget === null || extracted.minBudget > merged.minBudget) {
      merged.minBudget = extracted.minBudget;
    }
  }

  // Spice level: replace if explicitly mentioned
  if (extracted.spiceLevel && extracted.spiceLevel.length > 0) {
    merged.spiceLevel = extracted.spiceLevel;
  }

  // Sweetness: replace if explicitly mentioned
  if (extracted.sweetnessLevel && extracted.sweetnessLevel.length > 0) {
    merged.sweetnessLevel = extracted.sweetnessLevel;
  }

  // Dietary: replace if explicitly mentioned (more restrictive)
  if (extracted.dietaryType && extracted.dietaryType.length > 0) {
    merged.dietaryType = extracted.dietaryType;
  }

  // Allergens: accumulate (never remove once excluded)
  if (extracted.excludedAllergens && extracted.excludedAllergens.length > 0) {
    merged.excludedAllergens = [...new Set([...merged.excludedAllergens, ...extracted.excludedAllergens])];
  }

  // Taste tags: accumulate
  if (extracted.tasteTags && extracted.tasteTags.length > 0) {
    merged.tasteTags = [...new Set([...merged.tasteTags, ...extracted.tasteTags])];
  }

  // Food tags: accumulate
  if (extracted.foodTags && extracted.foodTags.length > 0) {
    merged.foodTags = [...new Set([...merged.foodTags, ...extracted.foodTags])];
  }

  // Protein: use higher requirement
  if (extracted.minProtein !== null && extracted.minProtein !== undefined) {
    if (merged.minProtein === null || extracted.minProtein > merged.minProtein) {
      merged.minProtein = extracted.minProtein;
    }
  }

  // Calories: use lower limit
  if (extracted.maxCalories !== null && extracted.maxCalories !== undefined) {
    if (merged.maxCalories === null || extracted.maxCalories < merged.maxCalories) {
      merged.maxCalories = extracted.maxCalories;
    }
  }

  // Outlet: replace if specified
  if (extracted.outletId) {
    merged.outletId = extracted.outletId;
  }

  // Category: replace if specified
  if (extracted.category) {
    merged.category = extracted.category;
  }

  return merged;
}

/**
 * Extract preferences from user message using AI or fallback
 */
async function extractPreferences(userMessage, session) {
  if (aiProvider.provider !== 'fallback' && aiProvider.apiKey) {
    const extractionPrompt = buildExtractionPrompt(userMessage, session.history);
    try {
      const response = await aiProvider.chatCompletion([
        { role: 'system', content: 'You are a preference extraction engine. Return ONLY valid JSON.' },
        { role: 'user', content: extractionPrompt }
      ], { temperature: 0.1, maxTokens: 300 });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const extracted = JSON.parse(jsonMatch[0]);
        return mergePreferences(session.accumulatedPreferences, extracted);
      }
    } catch (error) {
      console.warn('Preference extraction failed, using keyword-based fallback:', error.message);
    }
  }

  // Deterministic keyword-based extraction
  return keywordBasedExtraction(userMessage, session.accumulatedPreferences);
}

/**
 * Keyword-based preference extraction (fallback when AI unavailable)
 */
function keywordBasedExtraction(message, currentPrefs) {
  const prefs = { ...currentPrefs };
  const lower = message.toLowerCase();

  // Calorie limit extraction (must run BEFORE budget extraction so "under 500 calories" is not mistaken for ₹500)
  const calorieMatch = lower.match(/(?:under|below|less than|max|maximum|within)\s*(\d+)\s*(?:kcal|cal(?:ories?)?)/);
  if (calorieMatch) {
    const cal = parseInt(calorieMatch[1], 10);
    if (!Number.isNaN(cal) && (prefs.maxCalories === null || cal < prefs.maxCalories)) {
      prefs.maxCalories = cal;
    }
  }

  // Budget extraction (strip calorie phrases first so they never collide)
  const lowerForBudget = lower.replace(/(?:under|below|less than|max|maximum|within)\s*\d+\s*(?:kcal|cal(?:ories?)?)/g, '');
  const budgetMatch = lowerForBudget.match(/(?:under|below|less than|max|maximum|budget)[^\d]*(?:₹|rs\.?|rupees?)?\s*(\d+)/);
  if (budgetMatch) {
    const budget = parseInt(budgetMatch[1], 10);
    if (!Number.isNaN(budget) && (prefs.maxBudget === null || budget < prefs.maxBudget)) {
      prefs.maxBudget = budget;
    }
  }

  const exactBudgetMatch = lowerForBudget.match(/(?:₹|rs\.?|rupees?)\s*(\d+)/);
  if (exactBudgetMatch && !budgetMatch) {
    const budget = parseInt(exactBudgetMatch[1], 10);
    if (!Number.isNaN(budget) && (prefs.maxBudget === null || budget < prefs.maxBudget)) {
      prefs.maxBudget = budget;
    }
  }

  // Spice level
  if (/(spicy|hot|fiery|extra hot|very spicy)/.test(lower)) {
    prefs.spiceLevel = ['medium', 'hot', 'extra_hot'];
  } else if (/(mild|little spice|not too spicy)/.test(lower)) {
    prefs.spiceLevel = ['none', 'mild'];
  }

  // Sweetness
  if (/(sweet|dessert|sugary)/.test(lower)) {
    prefs.sweetnessLevel = ['medium', 'high'];
  }

  // Dietary
  if (/(vegan|plant[- ]?based)/.test(lower)) {
    prefs.dietaryType = ['vegan'];
  } else if (/(vegetarian|veg\b)/.test(lower)) {
    prefs.dietaryType = ['vegetarian', 'vegan'];
  } else if (/(non.?veg|non-vegetarian|chicken|meat|mutton)/.test(lower)) {
    prefs.dietaryType = ['non_vegetarian'];
  } else if (/(egg|eggs)/.test(lower) && !/(vegan|vegetarian)/.test(lower)) {
    prefs.dietaryType = ['egg', 'vegetarian', 'vegan'];
  }

  // Allergens
  const allergenKeywords = {
    peanuts: /peanut/,
    tree_nuts: /(tree nut|almond|cashew|walnut|nut allergy)/,
    dairy: /(dairy|milk|cheese|cream|lactose)/,
    gluten: /(gluten|wheat|celiac)/,
    soy: /soy/,
    eggs: /(egg|eggs)/,
    sesame: /sesame/,
    shellfish: /(shellfish|shrimp|prawn|crab)/
  };

  for (const [allergen, regex] of Object.entries(allergenKeywords)) {
    if (new RegExp(`(no|without|free|allergy|allergic).*${regex.source}|${regex.source}.*(free|allergy)`).test(lower)) {
      if (!prefs.excludedAllergens.includes(allergen)) {
        prefs.excludedAllergens.push(allergen);
      }
    }
  }

  // Taste tags
  const tasteKeywords = {
    spicy: /(spicy|hot|chilli|pepper)/,
    sweet: /(sweet|dessert|sugar|honey)/,
    sour: /(sour|tangy|tamarind|vinegar)/,
    savory: /(savory|umami|salty)/,
    tangy: /(tangy|tamarind|lemon|lime)/,
    cheesy: /(cheesy|cheese)/,
    crispy: /(crispy|crunchy|fried)/,
    creamy: /(creamy|cream|rich)/
  };

  for (const [tag, regex] of Object.entries(tasteKeywords)) {
    if (regex.test(lower) && !prefs.tasteTags.includes(tag)) {
      prefs.tasteTags.push(tag);
    }
  }

  // Food tags (nutritional goals)
  const foodKeywords = {
    healthy: /(healthy|nutritious|wholesome)/,
    filling: /(filling|hearty|heavy)/,
    high_protein: /(high protein|protein[- ]?rich|more protein)/,
    low_calorie: /(low calorie|low[- ]?cal|calorie[- ]?conscious|light)/,
    low_fat: /(low fat|low[- ]?fat)/,
    high_fiber: /(high fiber|fiber[- ]?rich)/,
    budget_friendly: /(budget|cheap|affordable|economical)/
  };

  for (const [tag, regex] of Object.entries(foodKeywords)) {
    if (regex.test(lower) && !prefs.foodTags.includes(tag)) {
      prefs.foodTags.push(tag);
    }

    // Set numeric targets for specific goals
    if (tag === 'high_protein' && prefs.minProtein === null) prefs.minProtein = 15;
    if (tag === 'low_calorie' && prefs.maxCalories === null) prefs.maxCalories = 350;
  }

  // Smart Meal Goal detection
  if (/(high[- ]?protein|protein[- ]?rich|more protein|muscle|high in protein)/.test(lower)) {
    prefs.goal = 'high_protein';
    if (/(fewer|less|low)\s*cal/.test(lower) && prefs.maxCalories === null) {
      prefs.maxCalories = 450;
    }
  } else if (/(low[- ]?cal|lower[- ]?cal|light meal|light for dinner|light dinner|calorie[- ]?conscious)/.test(lower) || calorieMatch) {
    prefs.goal = 'lower_calorie';
    if (prefs.maxCalories === null) prefs.maxCalories = 400;
  } else if (/(balanced|well[- ]?rounded|balanced lunch|balanced dinner|balanced meal)/.test(lower)) {
    prefs.goal = 'balanced';
  } else if (/(budget|cheap|affordable|economical)/.test(lower)) {
    prefs.goal = 'budget_friendly';
  }

  // Outlet detection
  const outletKeywords = {
    ik: /(infinity|kitchen)/,
    hc: /(house.*chow|chow)/,
    ss: /(southern|stories|dosa|idli)/,
    sn: /(snapeat|sandwich|wrap)/,
    hs: /(hotspot|burger|zinger)/
  };

  for (const [id, regex] of Object.entries(outletKeywords)) {
    if (regex.test(lower)) {
      prefs.outletId = id;
      break;
    }
  }

  return prefs;
}

/**
 * Extract up to 3 item names from a comparison request like:
 * "Compare paneer butter masala and dal makhani" or "Butter Chicken vs Chicken Biryani"
 */
function extractComparisonTargets(message) {
  let cleaned = message
    .replace(/^(please\s+)?compare\s+/i, '')
    .replace(/\b(nutrition|calories|protein|macros|prices?)\s+(of|between)\s+/i, '')
    .replace(/[?.!]+$/, '')
    .trim();

  const parts = cleaned
    .split(/\s+(?:vs\.?|versus|and|with)\s+|,\s*/i)
    .map(p => p.trim())
    .filter(p => p.length > 1);

  return parts.slice(0, 3);
}

/**
 * Format comparison response deterministically from retrieved menu data
 */
function formatComparisonResponse(comparison) {
  if (comparison.error && (!comparison.items || comparison.items.length === 0)) {
    return `${comparison.error}\n\nTry naming specific campus dishes, for example: "Compare Paneer Butter Masala and Dal Makhani" or "Compare Butter Chicken and Chicken Biryani".`;
  }

  let response = `📊 **Nutrition & Price Comparison**\n\n`;

  comparison.items.forEach((item, idx) => {
    const cal = item.caloriesKcal != null ? `${item.caloriesKcal} kcal` : 'N/A';
    const pro = item.proteinGrams != null ? `${item.proteinGrams}g protein` : 'N/A';
    const carbs = item.carbohydratesGrams != null ? `${item.carbohydratesGrams}g carbs` : 'N/A';
    const fat = item.fatGrams != null ? `${item.fatGrams}g fat` : 'N/A';
    const ings = item.ingredients && item.ingredients.length > 0
      ? item.ingredients.join(', ')
      : 'Ingredients not listed';

    response += `**${idx + 1}. ${item.name}** (${item.outletName}) — ₹${item.price}\n`;
    response += `   ${cal} · ${pro} · ${carbs} · ${fat}\n`;
    response += `   Ingredients: ${ings}\n`;
    response += `   *Data status: ${item.nutritionDisclosure}*\n\n`;
  });

  if (comparison.summaryText) {
    response += `**Summary:** ${comparison.summaryText}\n`;
  }

  if (comparison.notFound && comparison.notFound.length > 0) {
    response += `\n*Note: Could not find "${comparison.notFound.join(', ')}" in the current campus menu.*`;
  }

  return response;
}

/**
 * Format explanation for "Why did you recommend this meal?"
 */
function formatWhyRecommendedResponse(lastRecommendations) {
  if (!lastRecommendations || lastRecommendations.length === 0) {
    return `I haven't recommended a meal in this session yet! Ask me something like "Recommend a high-protein lunch" or "What can I eat under 500 calories?" and I'll explain every pick.`;
  }

  const top = lastRecommendations[0];
  const bd = top.scoreBreakdown || {};
  let response = `🔍 **Why I recommended ${top.name}** (${top.outletName}, ₹${top.price}):\n\n`;
  response += `• **Match Score:** ${top.matchScore}/100\n`;
  response += `• **Score Breakdown:** Goal fit (${bd.goalScore ?? 0} pts), Tag/Taste match (${bd.tagScore ?? 0} pts), Nutrition verification (${bd.verificationBonus ?? 0} pts)\n`;
  response += `• **Nutrition:** ${top.caloriesKcal ?? 'N/A'} kcal · ${top.proteinGrams ?? 'N/A'}g protein · ${top.carbohydratesGrams ?? 'N/A'}g carbs · ${top.fatGrams ?? 'N/A'}g fat\n`;
  response += `• **Reason:** ${top.explanation}\n`;
  response += `• **Data Status:** ${top.nutritionDisclosure || top.nutritionConfidence || 'Unavailable'}`;

  if (lastRecommendations.length > 1) {
    response += `\n\nOther ranked options: ${lastRecommendations.slice(1, 3).map(r => `${r.name} (${r.matchScore}/100)`).join(', ')}.`;
  }
  return response;
}

/**
 * Answer "Which outlet has the highest-protein meals?" from live DB
 */
async function answerHighestProteinOutletQuery() {
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const ranked = outlets.map(o => {
    const items = (o.menu || []).filter(m => m.inStock && m.proteinGrams != null);
    if (items.length === 0) return null;
    const topItem = items.reduce((max, cur) => cur.proteinGrams > max.proteinGrams ? cur : max);
    const avgProtein = items.reduce((s, cur) => s + cur.proteinGrams, 0) / items.length;
    return {
      outletName: o.name,
      outletId: o.outletId,
      topItem: topItem.name,
      topProtein: topItem.proteinGrams,
      topPrice: topItem.price,
      avgProtein: Number(avgProtein.toFixed(1)),
      highProteinCount: items.filter(i => i.proteinGrams >= 18).length
    };
  }).filter(Boolean).sort((a, b) => b.topProtein - a.topProtein || b.avgProtein - a.avgProtein);

  if (ranked.length === 0) return 'No outlets with protein data are currently open.';

  let resp = `💪 **Highest-Protein Campus Outlets (Live Menu Data)**\n\n`;
  ranked.slice(0, 5).forEach((o, i) => {
    resp += `${i + 1}. **${o.outletName}** — Top: **${o.topItem}** (${o.topProtein}g protein, ₹${o.topPrice}) · Avg: ${o.avgProtein}g/dish · ${o.highProteinCount} high-protein items (≥18g)\n`;
  });
  resp += `\n*All values are from the live Hungry Helm menu database (recipe-calculated estimates).*`;
  return resp;
}

/**
 * Answer "Which outlet serves X?" from live DB
 */
async function answerOutletServesQuery(userMessage) {
  const m = userMessage.toLowerCase().match(/(?:which outlet|where can i get|who serves|outlet.*serves?)\s+(?:serves?|has|have|sell|sells|for)?\s*([a-z\s]+)/i);
  let term = m ? m[1].replace(/[?.!]+$/, '').trim() : '';
  term = term.replace(/s$/, ''); // e.g. burritos -> burrito, momos -> momo
  if (!term || term.length < 2) return null;

  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const hits = [];
  outlets.forEach(o => {
    const matchingItems = (o.menu || []).filter(i =>
      i.inStock && (
        i.name.toLowerCase().includes(term) ||
        (i.category || '').toLowerCase().includes(term) ||
        (i.description || '').toLowerCase().includes(term)
      )
    );
    if (matchingItems.length > 0) {
      hits.push({ outletName: o.name, items: matchingItems });
    }
  });

  if (hits.length === 0) {
    return `No currently open outlet lists "${term}" on its menu.`;
  }

  let resp = `🏪 **Outlets serving "${term}":**\n\n`;
  hits.forEach(h => {
    const list = h.items.slice(0, 5).map(i => `${i.name} (₹${i.price})`).join(', ');
    resp += `• **${h.outletName}**: ${list}${h.items.length > 5 ? ` (+${h.items.length - 5} more)` : ''}\n`;
  });
  return resp;
}

/**
 * Answer "Which meals contain X?" from live DB ingredients/allergens/dietaryType
 */
async function answerIngredientContainsQuery(userMessage) {
  const m = userMessage.toLowerCase().match(/contain[s]?\s+([a-z\s]+)/i);
  let term = m ? m[1].replace(/[?.!]+$/, '').trim() : '';
  const singular = term.replace(/s$/, '');
  if (!term || term.length < 2) return null;

  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const matches = [];
  outlets.forEach(o => {
    (o.menu || []).forEach(i => {
      if (!i.inStock) return;
      const ingMatch = (i.ingredients || []).some(ing => ing.toLowerCase().includes(singular) || ing.toLowerCase().includes(term));
      const allgMatch = (i.allergens || []).some(a => a.toLowerCase().includes(singular) || a.toLowerCase().includes(term));
      const dietMatch = singular === 'egg' && i.dietaryType === 'egg';
      if (ingMatch || allgMatch || dietMatch) {
        matches.push({ name: i.name, outletName: o.name, price: i.price, protein: i.proteinGrams, calories: i.caloriesKcal });
      }
    });
  });

  if (matches.length === 0) {
    return `No available menu items list "${term}" in their recorded ingredients or allergens.`;
  }

  let resp = `🔎 **Meals containing "${term}" (${matches.length} found):**\n\n`;
  matches.slice(0, 8).forEach((item, idx) => {
    resp += `${idx + 1}. **${item.name}** (${item.outletName}) — ₹${item.price} · ${item.calories ?? 'N/A'} kcal · ${item.protein ?? 'N/A'}g protein\n`;
  });
  if (matches.length > 8) resp += `\n*...and ${matches.length - 8} more items.*`;
  return resp;
}

/**
 * Explain trained ML models using actual saved metadata
 */
function answerMLExplanationQuery(type) {
  const info = getModelInfo();
  if (!info.artifactsAvailable) {
    return 'ML model artifacts are not currently loaded. Please run the training pipeline first.';
  }
  if (type === 'classifier') {
    const c = info.classifier;
    const m = c.all_model_results[c.best_model].test;
    return `🧠 **Food Category Classification Model**\n\n` +
      `• **Selected Best Model:** ${c.best_model} (selected by Validation Macro F1)\n` +
      `• **Dataset:** ${c.dataset} (${c.split_sizes.total} deduplicated records: ${c.split_sizes.train} train / ${c.split_sizes.validation} val / ${c.split_sizes.test} test)\n` +
      `• **Input Features (per 100g):** ${c.features.join(', ')}\n` +
      `• **Target Classes (9):** ${c.classes.join(', ')}\n` +
      `• **Held-Out Test Metrics:** Accuracy = ${(m.accuracy * 100).toFixed(2)}% · Macro F1 = ${m.macro_f1} · Precision = ${m.precision_macro} · Recall = ${m.recall_macro}\n` +
      `• **Note:** Predictions are generated in real time by the saved scikit-learn pipeline and never overwrite database nutrition labels.`;
  }
  const r = info.regressor;
  const m = r.all_model_results[r.best_model].test;
  return `📈 **Calorie Estimation Regression Model**\n\n` +
    `• **Selected Best Model:** ${r.best_model} (selected by lowest Validation RMSE)\n` +
    `• **Dataset:** ${r.dataset} (${r.split_sizes.total} deduplicated records)\n` +
    `• **Input Features (per 100g):** ${r.features.join(', ')}\n` +
    `• **Target:** ${r.target}\n` +
    `• **Held-Out Test Metrics:** MAE = ${m.mae} kcal/100g · RMSE = ${m.rmse} kcal/100g · R² = ${m.r2}\n` +
    `• **Scientific Note:** ${r.note}`;
}

function parseWordQty(text) {
  const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, double: 2, triple: 3 };
  const lower = text.toLowerCase();
  const numMatch = lower.match(/\b(\d+)\b/);
  if (numMatch) return Math.max(1, Math.min(20, parseInt(numMatch[1], 10)));
  for (const [w, val] of Object.entries(words)) {
    if (new RegExp(`\\b${w}\\b`).test(lower)) return val;
  }
  return 1;
}

async function findDishInMenuByText(text) {
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const cleaned = text.toLowerCase()
    .replace(/\b(add|order|put|remove|delete|from|to|my|the|cart|please|servings?|plates?|of|a|an|one|two|three|four|five|\d+)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 2) return null;

  let best = null;
  let bestScore = 0;
  const tokens = cleaned.split(/\s+/).filter(t => t.length > 1);
  for (const o of outlets) {
    for (const m of (o.menu || [])) {
      const mLower = m.name.toLowerCase();
      if (mLower === cleaned) return { outlet: o, item: m };
      if (mLower.includes(cleaned) || cleaned.includes(mLower)) {
        return { outlet: o, item: m };
      }
      const hits = tokens.filter(t => mLower.includes(t)).length;
      if (hits > bestScore) {
        bestScore = hits;
        best = { outlet: o, item: m };
      }
    }
  }
  if (best && bestScore >= Math.max(1, Math.ceil(tokens.length * 0.6))) {
    return best;
  }
  return null;
}

function formatCartSummaryText(cart) {
  if (!cart || !cart.items || cart.items.length === 0) {
    return '🛒 **Your cart is currently empty.**\nAsk me for meal recommendations or say *"Add Paneer Momos to my cart"* to get started!';
  }
  let resp = `🛒 **Your Cart** (${cart.outletName})\n\n`;
  cart.items.forEach((i, idx) => {
    resp += `${idx + 1}. **${i.name}** × ${i.qty} — ₹${i.price * i.qty} (₹${i.price} each)\n`;
  });
  resp += `\n**Total Items:** ${cart.totalQty} · **Total Cost:** ₹${cart.totalAmount}`;
  return resp;
}

async function handleCartAddIntent(userId, userMessage, session) {
  if (!userId) {
    return { response: 'Please log in as a student so I can update your cart.', cart: null, cartConflict: null };
  }
  const qty = parseWordQty(userMessage);
  const match = await findDishInMenuByText(userMessage);
  if (!match) {
    return {
      response: 'I could not find that dish on any open campus outlet menu. Please check the exact dish name and try again.',
      cart: await getUserCart(userId),
      cartConflict: null
    };
  }
  const res = await addItemToCart(userId, {
    itemId: String(match.item._id),
    outletId: match.outlet.outletId,
    qty,
    replaceCart: false
  });
  if (res.conflict) {
    session.pendingCartConflict = {
      itemId: String(match.item._id),
      outletId: match.outlet.outletId,
      qty,
      itemName: match.item.name,
      outletName: match.outlet.name
    };
    return {
      response: `⚠️ **Multi-Outlet Notice:** Your cart currently holds items from **${res.currentOutletName}**. Hungry Helm processes one outlet per checkout.\n\nReply **"Yes, replace cart"** to switch to **${res.requestedOutletName}** and add **${qty} × ${match.item.name}**, or keep your current cart.`,
      cart: res.cart,
      cartConflict: res
    };
  }
  session.lastDiscussedDish = { ...match.item, outletId: match.outlet.outletId, outletName: match.outlet.name };
  return {
    response: `✅ Confirmed! Added **${qty} × ${match.item.name}** (${match.outlet.name}) to your cart.\n\n` + formatCartSummaryText(res.cart),
    cart: res.cart,
    cartConflict: null
  };
}

async function handleCartRemoveIntent(userId, userMessage) {
  if (!userId) {
    return { response: 'Please log in as a student to modify your cart.', cart: null };
  }
  const currentCart = await getUserCart(userId);
  if (!currentCart.items.length) {
    return { response: 'Your cart is already empty.', cart: currentCart };
  }
  const cleaned = userMessage.toLowerCase()
    .replace(/\b(remove|delete|drop|take out|from|my|the|cart|please)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const target = currentCart.items.find(i =>
    i.name.toLowerCase().includes(cleaned) || cleaned.includes(i.name.toLowerCase())
  );
  if (!target) {
    return {
      response: `I couldn't find "${cleaned || 'that item'}" in your cart.\n\n` + formatCartSummaryText(currentCart),
      cart: currentCart
    };
  }
  const updated = await updateCartItemQty(userId, target.menuItemId, 0);
  return {
    response: `🗑️ Removed **${target.name}** from your cart.\n\n` + formatCartSummaryText(updated),
    cart: updated
  };
}

function answerContextualPick(userMessage, session) {
  const list = session.lastRecommendations || [];
  if (list.length === 0) {
    return 'Ask me for recommendations first (for example, "Suggest something high in protein"), and then I can tell you which one is cheapest or highest in protein!';
  }
  const lower = userMessage.toLowerCase();
  let picked = list[0];
  let criterion = 'top match';
  if (/(cheapest|lowest price|least expensive|affordable)/.test(lower)) {
    picked = list.reduce((min, i) => i.price < min.price ? i : min, list[0]);
    criterion = 'cheapest option';
  } else if (/(most protein|highest protein)/.test(lower)) {
    picked = list.reduce((max, i) => (i.proteinGrams || 0) > (max.proteinGrams || 0) ? i : max, list[0]);
    criterion = 'highest-protein option';
  } else if (/(lightest|lowest calorie|fewest calorie)/.test(lower)) {
    picked = list.reduce((min, i) => (i.caloriesKcal ?? Infinity) < (min.caloriesKcal ?? Infinity) ? i : min, list[0]);
    criterion = 'lowest-calorie option';
  }
  session.lastDiscussedDish = picked;
  return `Among those options, **${picked.name}** (${picked.outletName}) is the **${criterion}** at **₹${picked.price}** (${picked.caloriesKcal ?? 'N/A'} kcal · ${picked.proteinGrams ?? 'N/A'}g protein · ${picked.carbohydratesGrams ?? 'N/A'}g carbs · ${picked.fatGrams ?? 'N/A'}g fat).`;
}

async function answerNutritionOrScalingQuery(userMessage, session) {
  const lower = userMessage.toLowerCase();
  const isScaling = /(two servings|2 servings|three servings|3 servings|\d+\s*servings|double|triple)/.test(lower);
  const multiplier = isScaling ? parseWordQty(userMessage) : 1;

  // Prefer explicitly named dish in message, else lastDiscussedDish, else lastRecommendations[0]
  let dish = null;
  const named = await findDishInMenuByText(
    userMessage.replace(/\b(how much|protein|calories|nutrition|nutritional values|will i get|from|this meal|change|if i order|what are|in)\b/gi, ' ')
  );
  if (named) {
    dish = { ...named.item, outletId: named.outlet.outletId, outletName: named.outlet.name };
  } else {
    dish = session.lastDiscussedDish || (session.lastRecommendations && session.lastRecommendations[0]) || null;
  }

  if (!dish) {
    return 'Which dish would you like nutrition details for? Name any campus dish (e.g., "Paneer Momos" or "Chicken Burrito"), or ask for meal recommendations first.';
  }
  session.lastDiscussedDish = dish;

  const scale = (v) => (v != null ? Number((v * multiplier).toFixed(1)) : 'N/A');
  const label = multiplier > 1 ? `${multiplier} servings of ${dish.name}` : `1 serving of ${dish.name}`;
  const servG = dish.servingSizeGrams ? `${dish.servingSizeGrams * multiplier}g total` : 'serving size N/A';

  return `🥗 **Nutrition for ${label}** (${dish.outletName} · ${servG})\n\n` +
    `• **Cost:** ₹${dish.price * multiplier}\n` +
    `• **Calories:** ${scale(dish.caloriesKcal)} kcal\n` +
    `• **Protein:** ${scale(dish.proteinGrams)} g\n` +
    `• **Carbohydrates:** ${scale(dish.carbohydratesGrams)} g\n` +
    `• **Fat:** ${scale(dish.fatGrams)} g\n` +
    `• **Fibre:** ${scale(dish.fiberGrams)} g\n` +
    `• **Source:** ${dish.nutritionConfidence || 'Unavailable'} (${dish.nutritionSource || 'recipe_calculated'})`;
}

async function answerDrinkPairing(userId, session) {
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const cart = userId ? await getUserCart(userId).catch(() => null) : null;
  const anchorOutletId = (cart && cart.outletId) || session.lastDiscussedDish?.outletId || session.lastRecommendations?.[0]?.outletId || null;

  const drinkRegex = /(drink|coffee|chai|beverage|latte|espresso|chocolate|soda|shake)/i;
  if (anchorOutletId) {
    const o = outlets.find(x => x.outletId === anchorOutletId);
    if (o) {
      const sameDrinks = (o.menu || []).filter(m => m.inStock && (drinkRegex.test(m.category) || drinkRegex.test(m.name)));
      if (sameDrinks.length > 0) {
        const list = sameDrinks.slice(0, 4).map(d => `• **${d.name}** — ₹${d.price} (${d.caloriesKcal ?? 'N/A'} kcal)`).join('\n');
        return `🥤 **Drinks available at ${o.name}** (same outlet as your meal — ready for single checkout):\n\n${list}`;
      }
    }
  }

  const cv = outlets.find(o => o.outletId === 'cv') || outlets.find(o => (o.menu || []).some(m => drinkRegex.test(m.category)));
  if (!cv) return 'No drinks are currently available on open outlet menus.';
  const drinks = (cv.menu || []).filter(m => m.inStock && (drinkRegex.test(m.category) || drinkRegex.test(m.name))).slice(0, 4);
  const note = anchorOutletId ? `Your current outlet doesn't list beverages, so here are options from **${cv.name}** (note: separate outlet checkout required):\n\n` : `🥤 **Popular Campus Drinks at ${cv.name}:**\n\n`;
  return note + drinks.map(d => `• **${d.name}** — ₹${d.price} (${d.caloriesKcal ?? 'N/A'} kcal · ${d.proteinGrams ?? 0}g protein)`).join('\n');
}

async function answerAlternativeOutlet(session) {
  const ref = session.lastDiscussedDish || (session.lastRecommendations && session.lastRecommendations[0]);
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const candidates = [];
  outlets.forEach(o => {
    if (ref && o.outletId === ref.outletId) return;
    (o.menu || []).forEach(m => {
      if (!m.inStock) return;
      if (ref && ref.isVeg && !m.isVeg) return;
      candidates.push({ ...m, outletId: o.outletId, outletName: o.name });
    });
  });

  if (candidates.length === 0) return 'No alternative dishes from other open outlets matched right now.';
  if (ref) {
    candidates.sort((a, b) => Math.abs((b.proteinGrams || 0) - (ref.proteinGrams || 0)) * -1 + Math.abs((a.caloriesKcal || 350) - (ref.caloriesKcal || 350)));
    candidates.sort((a, b) => Math.abs((a.proteinGrams || 0) - (ref.proteinGrams || 0)) - Math.abs((b.proteinGrams || 0) - (ref.proteinGrams || 0)));
  }
  const top = candidates.slice(0, 3);
  session.lastRecommendations = top;
  return {
    text: `🔄 **Alternatives from other campus outlets${ref ? ` (similar to ${ref.name})` : ''}:**\n\n` +
      top.map((t, i) => `${i + 1}. **${t.name}** (${t.outletName}) — ₹${t.price} · ${t.caloriesKcal ?? 'N/A'} kcal · ${t.proteinGrams ?? 'N/A'}g protein`).join('\n'),
    items: top
  };
}

async function answerHighestProteinDish() {
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const all = [];
  outlets.forEach(o => (o.menu || []).forEach(m => {
    if (m.inStock && m.proteinGrams != null) all.push({ ...m, outletId: o.outletId, outletName: o.name });
  }));
  all.sort((a, b) => b.proteinGrams - a.proteinGrams);
  const top = all.slice(0, 3);
  if (top.length === 0) return { text: 'No in-stock items have recorded protein data.', items: [] };
  return {
    text: `💪 **Highest-Protein Dishes Across Campus:**\n\n` +
      top.map((d, i) => `${i + 1}. **${d.name}** (${d.outletName}) — **${d.proteinGrams}g protein** · ${d.caloriesKcal ?? 'N/A'} kcal · ₹${d.price}`).join('\n'),
    items: top
  };
}

/**
 * Process a user message and generate AI response
 */
async function processMessage(sessionId, userMessage, userId = null) {
  const session = getSession(sessionId);

  // Add user message to history
  session.history.push({ role: 'user', content: userMessage, timestamp: Date.now() });

  let response;
  let intent = 'recommendation';
  let recommendations = [];
  let comparison = null;
  let cart = null;
  let cartConflict = null;

  const lower = userMessage.toLowerCase().trim();

  // 0. Pending multi-outlet conflict confirmation
  if (session.pendingCartConflict && /\b(yes|confirm|replace|switch)\b/i.test(lower)) {
    const p = session.pendingCartConflict;
    session.pendingCartConflict = null;
    if (userId) {
      const res = await addItemToCart(userId, { ...p, replaceCart: true });
      cart = res.cart;
      intent = 'cart_replace_confirmed';
      response = `✅ Replaced cart with **${p.outletName}** and added **${p.qty} × ${p.itemName}**.\n\n` + formatCartSummaryText(cart);
    }
  } else if (session.pendingCartConflict && /\b(no|cancel|keep)\b/i.test(lower)) {
    session.pendingCartConflict = null;
    intent = 'cart_replace_cancelled';
    response = 'Okay, kept your existing cart unchanged.';
  } else {
    const isWhyQuery = /\bwhy\b.*(recommend|pick|suggest|choose|this meal)/i.test(lower);
    const isExplainClassifier = /(explain|how does).*(food[- ]?category|category prediction|classifier)/i.test(lower);
    const isExplainCalorieModel = /(explain|how does).*(calorie estimation|calorie model|calorie regressor|regression)/i.test(lower);
    const isHighestProteinOutlet = /(which|what)\s+outlet.*(highest|most)[- ]+protein/i.test(lower);
    const isHighestProteinDish = !/(for its price|per rupee|value)/i.test(lower) && /(which|what)\s+(dish|meal|item|food).*(most|highest)[- ]+protein/i.test(lower);
    const isOutletServes = /(which outlet|who)\s+(serves?|sells?|has|have)\s+|where can i (get|find|order)\s+/i.test(lower);
    const isContainsIngredient = /which\s+(meals|items|dishes|food).*contain[s]?\s+/i.test(lower);
    const isCompareQuery = /\b(compare|vs\.?|versus)\b/i.test(lower);
    const isCartCheckout = /\b(checkout|place my order|confirm my order|pay now)\b/i.test(lower);
    const isCartClear = /\b(clear|empty)\s+(my\s+)?cart\b/i.test(lower);
    const isCartShow = /\b(show|view|what.?s in|check)\s+(my\s+)?cart\b|how much will everything cost|cart total/i.test(lower);
    const isCartRemove = /\b(remove|delete)\b.*(cart|coffee|momos?|burger|burrito|rice|sandwich|omelette|wrap|fries|bowl|tea|chai|bread|brownie|item)/i.test(lower);
    const isCartAdd = /\badd\b.+to (my )?cart\b|\badd\s+(\d+|one|two|three|four|five)\s+/i.test(lower);
    const isContextualPick = /(which one|which of these|which is)\s+(is\s+)?(the\s+)?(cheapest|most protein|highest protein|lightest|lowest calorie)/i.test(lower);
    const isDrinkPairing = /(suggest|recommend|what).*\bdrink\b.*\bwith\b/i.test(lower);
    const isAltOutlet = /\balternative\b.*\b(another|different|other)\s+outlet/i.test(lower);
    const isNutritionOrScaling = /(how much protein|how many calories|nutritional values? change|two servings|2 servings|three servings|3 servings|\d+\s*servings)/i.test(lower);
    const isBestValueQuery = /(best value|where should i eat|most protein.*price|protein per rupee|protein for its price|best.*combination)/i.test(lower);
    const isOutOfScope = /(weather|stock market|bitcoin|president|capital of|write a poem|python code|javascript code|solve.*equation)/i.test(lower) &&
      !/(food|meal|eat|protein|calorie|carb|fat|price|cart|outlet|menu|momo|burger|burrito|coffee|egg|veg)/i.test(lower);

    if (isOutOfScope) {
      intent = 'out_of_scope';
      response = `I'm **HELM AI**, Hungry Helm's campus food & nutrition assistant. I can't help with general non-food topics, but I can help you:\n• Discover high-protein, vegetarian, or budget meals\n• Compare campus dishes or scale serving nutrition\n• Check which outlet serves a dish or contains an ingredient\n• Manage your cart across campus outlets`;
    } else if (isWhyQuery) {
      intent = 'explain';
      response = formatWhyRecommendedResponse(session.lastRecommendations);
      recommendations = session.lastRecommendations || [];
    } else if (isExplainClassifier) {
      intent = 'ml_explain_classifier';
      response = answerMLExplanationQuery('classifier');
    } else if (isExplainCalorieModel) {
      intent = 'ml_explain_regressor';
      response = answerMLExplanationQuery('regressor');
    } else if (isCartCheckout) {
      intent = 'cart_checkout_confirm';
      cart = userId ? await getUserCart(userId) : null;
      response = cart && cart.items.length > 0
        ? `⚠️ **Checkout Confirmation Required:** Placing an order is irreversible.\n\n` + formatCartSummaryText(cart) + `\n\nPlease click the **🛒 Cart** button (top bar / floating button) and click **Checkout & Pay** to confirm payment.`
        : 'Your cart is empty — add items before checking out.';
    } else if (isCartClear) {
      intent = 'cart_clear';
      cart = userId ? await clearUserCart(userId) : null;
      response = '🗑️ Your cart has been cleared.';
    } else if (isCartShow) {
      intent = 'cart_show';
      cart = userId ? await getUserCart(userId) : null;
      response = formatCartSummaryText(cart);
    } else if (isCartRemove) {
      intent = 'cart_remove';
      const r = await handleCartRemoveIntent(userId, userMessage);
      response = r.response;
      cart = r.cart;
    } else if (isCartAdd) {
      intent = 'cart_add';
      const r = await handleCartAddIntent(userId, userMessage, session);
      response = r.response;
      cart = r.cart;
      cartConflict = r.cartConflict;
    } else if (isContextualPick) {
      intent = 'contextual_followup';
      response = answerContextualPick(userMessage, session);
    } else if (isNutritionOrScaling) {
      intent = 'nutrition_reasoning';
      response = await answerNutritionOrScalingQuery(userMessage, session);
    } else if (isDrinkPairing) {
      intent = 'drink_pairing';
      response = await answerDrinkPairing(userId, session);
    } else if (isAltOutlet) {
      intent = 'outlet_alternative';
      const alt = await answerAlternativeOutlet(session);
      response = alt.text;
      recommendations = alt.items || [];
    } else if (isHighestProteinOutlet) {
      intent = 'outlet_protein';
      response = await answerHighestProteinOutletQuery();
    } else if (isHighestProteinDish) {
      intent = 'dish_highest_protein';
      const hp = await answerHighestProteinDish();
      response = hp.text;
      recommendations = hp.items;
      session.lastRecommendations = recommendations;
      if (recommendations[0]) session.lastDiscussedDish = recommendations[0];
    } else if (isOutletServes) {
      intent = 'outlet_serves';
      response = (await answerOutletServesQuery(userMessage)) || 'Please specify a dish name to search across campus outlets.';
    } else if (isContainsIngredient) {
      intent = 'ingredient_search';
      response = (await answerIngredientContainsQuery(userMessage)) || 'Please specify an ingredient to search.';
    } else if (isCompareQuery) {
      intent = 'comparison';
      const targets = extractComparisonTargets(userMessage);
      comparison = await compareMenuItems(targets);
      session.lastComparison = comparison;
      response = formatComparisonResponse(comparison);
    } else {
      const preferences = await extractPreferences(userMessage, session);
      session.accumulatedPreferences = preferences;

      if (isBestValueQuery) {
        intent = 'best_value';
        const budget = preferences.maxBudget || 500;
        const analysis = await getBestValueAnalysis(budget);
        response = formatBestValueResponse(analysis, budget);
      } else {
        const result = await getRecommendations(preferences, { limit: 4, includeCombinations: !!preferences.maxBudget });
        recommendations = result.recommendations || [];
        session.lastRecommendations = recommendations;
        if (recommendations[0]) session.lastDiscussedDish = recommendations[0];

        if (aiProvider.provider !== 'fallback' && aiProvider.apiKey && recommendations.length > 0) {
          try {
            const prompt = buildRecommendationPrompt(userMessage, recommendations, preferences, session.history);
            response = await aiProvider.chatCompletion([
              { role: 'system', content: 'Explain ONLY the retrieved menu items and exact numbers provided. Never invent nutrition facts or items.' },
              { role: 'user', content: prompt }
            ], { temperature: 0.4, maxTokens: 450 });
          } catch (err) {
            console.warn('LLM explanation failed, using deterministic formatter:', err.message);
            response = formatRecommendationResponse(result, userMessage, session.history);
          }
        } else {
          response = formatRecommendationResponse(result, userMessage, session.history);
        }
      }
    }
  }

  // Add assistant response to history
  session.history.push({ role: 'assistant', content: response, timestamp: Date.now() });

  // Keep history manageable (last 20 messages)
  if (session.history.length > 20) {
    session.history = session.history.slice(-20);
  }

  return {
    response,
    preferences: session.accumulatedPreferences,
    recommendations,
    comparison,
    cart,
    cartConflict,
    intent,
    sessionId
  };
}

/**
 * Format regular recommendation response
 */
function formatRecommendationResponse(result, userMessage, history) {
  const { recommendations, combinations, totalMatches, skippedForMissingCalories, appliedPreferences } = result;

  if (totalMatches === 0) {
    return formatNoMatchesResponse(appliedPreferences);
  }

  let response = `I found ${totalMatches} item${totalMatches !== 1 ? 's' : ''} matching your request. Here are my top picks:\n\n`;

  recommendations.forEach((item, index) => {
    const nutrition = [];
    if (item.caloriesKcal != null) nutrition.push(`${item.caloriesKcal} kcal`);
    if (item.proteinGrams != null) nutrition.push(`${item.proteinGrams}g protein`);
    if (item.carbohydratesGrams != null) nutrition.push(`${item.carbohydratesGrams}g carbs`);
    if (item.fatGrams != null) nutrition.push(`${item.fatGrams}g fat`);

    const nutritionStr = nutrition.length > 0 ? nutrition.join(' · ') : 'Nutrition data unavailable';
    const confidenceNote = item.nutritionConfidence && item.nutritionConfidence !== 'Unavailable'
      ? ` • Nutrition: ${item.nutritionConfidence}`
      : ' • Nutrition: Unavailable';

    response += `**${index + 1}. ${item.name}** (${item.outletName}) — ₹${item.price} [Score: ${item.matchScore ?? 0}/100]\n`;
    response += `   ${nutritionStr}${confidenceNote}\n`;
    response += `   *Why: ${item.explanation}*\n\n`;
  });

  if (skippedForMissingCalories > 0 && appliedPreferences.maxCalories) {
    response += `*Note: ${skippedForMissingCalories} available item(s) were excluded because their calorie information is missing and cannot be verified against your ${appliedPreferences.maxCalories} kcal limit.*\n\n`;
  }

  // Add combinations if available
  if (combinations && combinations.length > 0) {
    response += `**💡 Meal Combinations under ₹${appliedPreferences.maxBudget}:**\n\n`;
    combinations.slice(0, 2).forEach((combo, i) => {
      const names = combo.items.map(i => i.name).join(' + ');
      response += `**Combo ${i + 1}:** ${names}\n`;
      response += `   Total: ₹${combo.totalPrice} | Protein: ${combo.totalProtein}g | Calories: ${combo.totalCalories} kcal\n`;
      response += `   Outlets: ${combo.outlets.join(', ')}\n\n`;
    });
  }

  // Follow-up suggestion
  response += generateFollowUp(appliedPreferences, recommendations);

  return response;
}

/**
 * Format no matches response
 */
function formatNoMatchesResponse(preferences) {
  let response = `I couldn't find any items matching all your criteria. `;

  const constraints = [];
  if (preferences.maxBudget) constraints.push(`budget under ₹${preferences.maxBudget}`);
  if (preferences.dietaryType) constraints.push(`${preferences.dietaryType.join('/')} diet`);
  if (preferences.excludedAllergens.length > 0) constraints.push(`no ${preferences.excludedAllergens.join(', ')}`);
  if (preferences.spiceLevel) constraints.push(`${preferences.spiceLevel.join('/')} spice`);
  if (preferences.tasteTags.length > 0) constraints.push(`${preferences.tasteTags.join(', ')} flavor`);

  response += `You asked for: ${constraints.join(', ')}.\n\n`;

  response += `**Suggestions to find options:**\n`;
  if (preferences.maxBudget && preferences.maxBudget < 100) {
    response += `• Try increasing your budget — many items start around ₹50-80\n`;
  }
  if (preferences.dietaryType) {
    response += `• Consider expanding dietary preference (e.g., vegetarian includes vegan options)\n`;
  }
  if (preferences.excludedAllergens.length > 0) {
    response += `• Some outlets may have allergen-free versions — check with staff\n`;
  }
  response += `• Use the Food Discovery filters to browse visually\n`;

  return response;
}

/**
 * Format best value finder response
 */
function formatBestValueResponse(analysis, budget) {
  if (analysis.error) {
    return `No items available under ₹${budget}. Try a higher budget or check other outlets.`;
  }

  const { overall, outlets, combinations } = analysis;

  let response = `💰 **Best Value Analysis for ₹${budget}**\n\n`;

  response += `**Overall Winners Across Campus:**\n`;
  response += `🏆 Cheapest: **${overall.cheapest.name}** at ${overall.cheapest.outlet} — ₹${overall.cheapest.price} (${overall.cheapest.protein}g protein, ${overall.cheapest.calories}kcal)\n`;
  response += `💪 Highest Protein: **${overall.highestProtein.name}** at ${overall.highestProtein.outlet} — ${overall.highestProtein.protein}g protein for ₹${overall.highestProtein.price}\n`;
  response += `🥗 Lowest Calorie: **${overall.lowestCalorie.name}** at ${overall.lowestCalorie.outlet} — ${overall.lowestCalorie.calories}kcal for ₹${overall.lowestCalorie.price}\n`;
  response += `📊 Best Protein/₹: **${overall.bestProteinPerRupee.name}** at ${overall.bestProteinPerRupee.outlet} — ${overall.bestProteinPerRupee.score}g protein per ₹100\n\n`;

  response += `**By Outlet:**\n`;
  outlets.forEach(o => {
    response += `• **${o.outletName}** (${o.affordableCount} items under budget)\n`;
    response += `  Cheapest: ${o.cheapest.name} (₹${o.cheapest.price}) | `;
    response += `Highest Protein: ${o.highestProtein.name} (${o.highestProtein.protein}g) | `;
    response += `Lowest Cal: ${o.lowestCalorie.name} (${o.lowestCalorie.calories}kcal)\n`;
  });

  if (combinations && combinations.length > 0) {
    response += `\n**🍽️ Top Multi-Item Combinations:**\n`;
    combinations.forEach((combo, i) => {
      const names = combo.items.map(i => i.name).join(' + ');
      response += `${i + 1}. ${names} — ₹${combo.totalPrice} | ${combo.totalProtein}g protein | ${combo.totalCalories} kcal\n`;
    });
  }

  response += `\n*Want me to filter by dietary preference, spice level, or specific taste?*`;

  return response;
}

/**
 * Generate contextual follow-up question
 */
function generateFollowUp(preferences, recommendations) {
  const followUps = [];

  if (!preferences.maxBudget) {
    followUps.push("What's your budget?");
  }
  if (!preferences.dietaryType) {
    followUps.push("Any dietary preference (veg/vegan/non-veg)?");
  }
  if (preferences.tasteTags.length === 0 && preferences.foodTags.length === 0) {
    followUps.push("Any specific taste or nutrition goal?");
  }

  if (followUps.length === 0) {
    return "Want me to narrow it down further — maybe by budget, spice level, or a specific outlet?";
  }

  return `You can also tell me: ${followUps.join(', ')}.`;
}

/**
 * Clear a session
 */
function clearSession(sessionId) {
  sessions.delete(sessionId);
}

/**
 * Get session info
 */
function getSessionInfo(sessionId) {
  const session = sessions.get(sessionId);
  if (!session) return null;
  return {
    id: session.id,
    messageCount: session.history.length,
    preferences: session.accumulatedPreferences,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt
  };
}

module.exports = {
  processMessage,
  getSession,
  clearSession,
  getSessionInfo,
  mergePreferences,
  extractPreferences,
  keywordBasedExtraction,
  extractComparisonTargets,
  formatComparisonResponse
};