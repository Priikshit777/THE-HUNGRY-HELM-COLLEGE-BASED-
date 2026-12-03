const router = require('express').Router();
const Outlet = require('../models/Outlet');
const { getModelInfo, runPrediction, findSimilarFoods, checkMlHealth, ensureMlServerRunning } = require('../services/mlService');

async function resolveDishToPer100g(itemRef) {
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  let found = null;
  for (const outlet of outlets) {
    const match = (outlet.menu || []).find(
      m => m.itemCode === itemRef || String(m._id) === itemRef || m.name.toLowerCase() === String(itemRef).toLowerCase()
    );
    if (match) {
      found = { ...match, outletId: outlet.outletId, outletName: outlet.name };
      break;
    }
  }
  if (!found) return null;

  const serving = found.servingSizeGrams || 100;
  const factor = 100 / serving;
  return {
    databaseNutrition: {
      _id: String(found._id),
      itemCode: found.itemCode,
      name: found.name,
      outletId: found.outletId,
      outletName: found.outletName,
      category: found.category,
      dietaryType: found.dietaryType,
      isVeg: found.isVeg,
      price: found.price,
      servingSizeGrams: serving,
      caloriesKcal: found.caloriesKcal,
      proteinGrams: found.proteinGrams,
      carbohydratesGrams: found.carbohydratesGrams,
      fatGrams: found.fatGrams,
      fiberGrams: found.fiberGrams,
      ingredients: found.ingredients || [],
      ingredientDescriptions: found.ingredientDescriptions || '',
      nutritionConfidence: found.nutritionConfidence || 'Unavailable',
      nutritionSource: found.nutritionSource || '',
      isDatabaseValue: true
    },
    per100gPayload: {
      protein: found.proteinGrams != null ? Number((found.proteinGrams * factor).toFixed(2)) : 0,
      carbs: found.carbohydratesGrams != null ? Number((found.carbohydratesGrams * factor).toFixed(2)) : 0,
      fat: found.fatGrams != null ? Number((found.fatGrams * factor).toFixed(2)) : 0,
      fiber: found.fiberGrams != null ? Number((found.fiberGrams * factor).toFixed(2)) : null,
      calories: found.caloriesKcal != null ? Number((found.caloriesKcal * factor).toFixed(2)) : null,
      servingSizeGrams: serving
    }
  };
}

// GET /api/ml/health — Check persistent Python ML service health
router.get('/health', async (req, res) => {
  try {
    await ensureMlServerRunning();
    const health = await checkMlHealth();
    res.json({ success: true, ...health });
  } catch (err) {
    res.status(503).json({ success: false, ok: false, message: err.message });
  }
});

// GET /api/ml/info — Trained model metadata, metrics, and dataset provenance
router.get('/info', (req, res) => {
  const info = getModelInfo();
  res.json({ success: true, ...info });
});

// POST /api/ml/predict — Predict food category, calories, macro share & KNN similar foods
router.post('/predict', async (req, res, next) => {
  try {
    const { itemRef, protein, carbs, fat, fiber, calories, servingSizeGrams, topK } = req.body;

    let databaseItem = null;
    let payload = {
      protein: protein !== undefined && protein !== '' ? Number(protein) : undefined,
      carbs: carbs !== undefined && carbs !== '' ? Number(carbs) : undefined,
      fat: fat !== undefined && fat !== '' ? Number(fat) : undefined,
      fiber: fiber !== undefined && fiber !== '' && fiber !== null ? Number(fiber) : null,
      calories: calories !== undefined && calories !== '' && calories !== null ? Number(calories) : null,
      servingSizeGrams: servingSizeGrams !== undefined && servingSizeGrams !== '' ? Number(servingSizeGrams) : 100,
      topK: topK !== undefined ? Number(topK) : 5
    };

    if (itemRef) {
      const resolved = await resolveDishToPer100g(String(itemRef));
      if (!resolved) {
        return res.status(404).json({ success: false, message: `Menu item "${itemRef}" not found` });
      }
      databaseItem = resolved.databaseNutrition;
      // Allow custom servingSizeGrams scaling override even when a dish is selected
      payload = {
        ...resolved.per100gPayload,
        servingSizeGrams: servingSizeGrams !== undefined && servingSizeGrams !== ''
          ? Number(servingSizeGrams)
          : resolved.per100gPayload.servingSizeGrams,
        topK: topK !== undefined ? Number(topK) : 5
      };
    }

    if (
      payload.protein === undefined || Number.isNaN(payload.protein) ||
      payload.carbs === undefined || Number.isNaN(payload.carbs) ||
      payload.fat === undefined || Number.isNaN(payload.fat)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid numeric protein, carbs, and fat (per 100g) or itemRef are required'
      });
    }

    const prediction = await runPrediction(payload);

    res.json({
      success: true,
      inputPer100g: payload,
      databaseNutrition: databaseItem,
      prediction
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ml/similar — Retrieve nutritionally similar foods from HF 5K & Katori datasets
router.post('/similar', async (req, res, next) => {
  try {
    const { itemRef, protein, carbs, fat, fiber, calories, topK } = req.body;
    let payload = {
      protein: protein !== undefined ? Number(protein) : undefined,
      carbs: carbs !== undefined ? Number(carbs) : undefined,
      fat: fat !== undefined ? Number(fat) : undefined,
      fiber: fiber !== undefined && fiber !== '' && fiber !== null ? Number(fiber) : null,
      calories: calories !== undefined && calories !== '' && calories !== null ? Number(calories) : null,
      topK: topK !== undefined ? Number(topK) : 5
    };

    let sourceDish = null;
    if (itemRef) {
      const resolved = await resolveDishToPer100g(String(itemRef));
      if (!resolved) {
        return res.status(404).json({ success: false, message: `Menu item "${itemRef}" not found` });
      }
      sourceDish = resolved.databaseNutrition;
      payload = { ...resolved.per100gPayload, topK: topK !== undefined ? Number(topK) : 5 };
    }

    const result = await findSimilarFoods(payload);
    res.json({ success: true, sourceDish, ...result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
