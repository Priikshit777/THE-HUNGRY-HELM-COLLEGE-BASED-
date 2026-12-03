/**
 * Food Recommendation Engine
 * Core logic for filtering, ranking, and explaining food recommendations
 * Works with actual menu data from the database
 */

const Outlet = require('../../models/Outlet');

/**
 * Dietary type compatibility matrix
 * Returns true if itemDietary matches userDietary preference
 */
function matchesDietary(itemDietary, userDietary) {
  if (!userDietary) return true;
  const preferences = Array.isArray(userDietary) ? userDietary : [userDietary];

  // Vegetarian users can eat vegetarian and vegan
  if (preferences.includes('vegetarian')) {
    return ['vegetarian', 'vegan'].includes(itemDietary);
  }
  // Vegan users can only eat vegan
  if (preferences.includes('vegan')) {
    return itemDietary === 'vegan';
  }
  // Non-vegetarian users can eat anything
  if (preferences.includes('non_vegetarian')) {
    return true;
  }
  // Egg users can eat egg, vegetarian, vegan
  if (preferences.includes('egg')) {
    return ['egg', 'vegetarian', 'vegan'].includes(itemDietary);
  }
  return true;
}

/**
 * Check if item contains any excluded allergens
 */
function hasExcludedAllergens(itemAllergens, excludedAllergens) {
  if (!excludedAllergens || excludedAllergens.length === 0) return false;
  if (!itemAllergens || itemAllergens.length === 0) return false;
  return excludedAllergens.some(a => itemAllergens.includes(a));
}

/**
 * Check spice level compatibility
 * User provides acceptable levels, item must be within range
 */
function matchesSpiceLevel(itemSpice, userSpiceLevels) {
  if (!userSpiceLevels || userSpiceLevels.length === 0) return true;
  const levels = ['none', 'mild', 'medium', 'hot', 'extra_hot'];
  const itemIndex = levels.indexOf(itemSpice);
  if (itemIndex === -1) return true; // unknown spice level, allow
  return userSpiceLevels.some(level => levels.indexOf(level) === itemIndex);
}

/**
 * Check sweetness level compatibility
 */
function matchesSweetness(itemSweetness, userSweetnessLevels) {
  if (!userSweetnessLevels || userSweetnessLevels.length === 0) return true;
  const levels = ['none', 'low', 'medium', 'high'];
  const itemIndex = levels.indexOf(itemSweetness);
  if (itemIndex === -1) return true;
  return userSweetnessLevels.some(level => levels.indexOf(level) === itemIndex);
}

/**
 * Check if item has any of the desired taste tags
 */
function matchesTasteTags(itemTags, userTasteTags) {
  if (!userTasteTags || userTasteTags.length === 0) return true;
  if (!itemTags || itemTags.length === 0) return false;
  return userTasteTags.some(tag => itemTags.includes(tag));
}

/**
 * Check if item has any of the desired food tags
 */
function matchesFoodTags(itemTags, userFoodTags) {
  if (!userFoodTags || userFoodTags.length === 0) return true;
  if (!itemTags || itemTags.length === 0) return false;
  return userFoodTags.some(tag => itemTags.includes(tag));
}

const NON_VEG_INGREDIENT_KEYWORDS = [
  'chicken', 'mutton', 'lamb', 'goat', 'beef', 'pork', 'fish',
  'prawn', 'shrimp', 'crab', 'lobster', 'shellfish', 'meat', 'bacon', 'ham'
];

/**
 * Inspect whether an item's vegetarian claim is supported by ingredient data
 */
function assessVegetarianSupport(item) {
  const isTaggedVeg = ['vegetarian', 'vegan'].includes(item.dietaryType);
  const ingredients = Array.isArray(item.ingredients) ? item.ingredients : [];
  if (!isTaggedVeg) {
    return { supported: false, verifiedByIngredients: false, note: 'Tagged non-vegetarian/egg' };
  }
  if (ingredients.length === 0) {
    return {
      supported: false,
      verifiedByIngredients: false,
      note: 'Tagged vegetarian, but ingredient list is missing — verify with staff'
    };
  }
  const joined = ingredients.join(' ').toLowerCase();
  const conflicting = NON_VEG_INGREDIENT_KEYWORDS.find(kw => new RegExp(`\\b${kw}\\b`).test(joined));
  if (conflicting) {
    return {
      supported: false,
      verifiedByIngredients: false,
      note: `Ingredient "${conflicting}" conflicts with vegetarian tag`
    };
  }
  return {
    supported: true,
    verifiedByIngredients: true,
    note: 'Verified vegetarian via dietary tag & ingredient list'
  };
}

/**
 * Identify missing nutrition or ingredient fields on a menu item
 */
function getMissingNutritionFields(item) {
  const missing = [];
  if (item.caloriesKcal === null || item.caloriesKcal === undefined) missing.push('calories');
  if (item.proteinGrams === null || item.proteinGrams === undefined) missing.push('protein');
  if (item.carbohydratesGrams === null || item.carbohydratesGrams === undefined) missing.push('carbohydrates');
  if (item.fatGrams === null || item.fatGrams === undefined) missing.push('fat');
  if (!Array.isArray(item.ingredients) || item.ingredients.length === 0) missing.push('ingredients');
  return missing;
}

/**
 * Apply hard constraints to filter menu items
 * Hard constraints: budget, availability, dietary, allergens, outlet, strict calorie cap
 */
function applyHardConstraints(items, preferences) {
  return items.filter(item => {
    // Budget constraint
    if (preferences.maxBudget !== null && preferences.maxBudget !== undefined) {
      if (item.price > preferences.maxBudget) return false;
    }
    if (preferences.minBudget !== null && preferences.minBudget !== undefined) {
      if (item.price < preferences.minBudget) return false;
    }

    // Calorie limit constraint (exclude items exceeding limit; if strictCalories, also exclude unknown calories)
    if (preferences.maxCalories !== null && preferences.maxCalories !== undefined) {
      if (item.caloriesKcal === null || item.caloriesKcal === undefined) {
        if (preferences.strictCalories !== false) return false;
      } else if (item.caloriesKcal > preferences.maxCalories) {
        return false;
      }
    }

    // Availability
    if (preferences.availabilityRequired && !item.inStock) return false;

    // Dietary restriction
    if (!matchesDietary(item.dietaryType, preferences.dietaryType)) return false;

    // When strict vegetarian ingredient verification is requested
    if (preferences.requireVerifiedIngredients && preferences.dietaryType) {
      const prefs = Array.isArray(preferences.dietaryType) ? preferences.dietaryType : [preferences.dietaryType];
      if (prefs.includes('vegetarian') && !assessVegetarianSupport(item).supported) {
        return false;
      }
    }

    // Allergen exclusion
    if (hasExcludedAllergens(item.allergens, preferences.excludedAllergens)) return false;

    // Specific outlet requested
    if (preferences.outletId && item.outletId !== preferences.outletId) return false;

    // Category filter
    if (preferences.category && item.category !== preferences.category) return false;

    return true;
  });
}

/**
 * Calculate transparent match score and component breakdown for soft preferences
 * Higher score = better match (0-100 scale)
 */
function calculateScoreBreakdown(item, preferences) {
  const goal = preferences.goal || null;
  const breakdown = {
    goalScore: 0,
    proteinScore: 0,
    calorieScore: 0,
    balanceScore: 0,
    budgetScore: 0,
    tagScore: 0,
    verificationBonus: 0,
    totalScore: 0
  };

  const hasMacros = item.caloriesKcal != null && item.proteinGrams != null &&
    item.carbohydratesGrams != null && item.fatGrams != null;

  // 1. Goal-driven scoring (up to 55 pts)
  if (goal === 'high_protein') {
    if (item.proteinGrams != null) {
      // Scale protein: 35g+ gets full 40 pts, plus up to 15 pts for protein/rupee density
      breakdown.proteinScore = Math.round(Math.min(item.proteinGrams / 35, 1) * 40);
      const proteinPer100Rs = item.price > 0 ? (item.proteinGrams / item.price) * 100 : 0;
      breakdown.budgetScore = Math.round(Math.min(proteinPer100Rs / 20, 1) * 15);
      breakdown.goalScore = breakdown.proteinScore + breakdown.budgetScore;
    }
  } else if (goal === 'lower_calorie') {
    if (item.caloriesKcal != null) {
      // Lower calories score higher: 100 kcal -> 50 pts, 600+ kcal -> 0 pts
      const calFactor = Math.max(0, 1 - Math.max(0, item.caloriesKcal - 100) / 500);
      breakdown.calorieScore = Math.round(calFactor * 50);
      breakdown.goalScore = breakdown.calorieScore;
    }
  } else if (goal === 'balanced') {
    if (hasMacros) {
      let bal = 0;
      // Moderate calories (250-550 kcal ideal for a meal)
      if (item.caloriesKcal >= 250 && item.caloriesKcal <= 550) bal += 18;
      else if (item.caloriesKcal >= 180 && item.caloriesKcal <= 650) bal += 10;
      // Solid protein (>= 12g)
      if (item.proteinGrams >= 14) bal += 18;
      else if (item.proteinGrams >= 8) bal += 10;
      // Reasonable fat (<= 22g)
      if (item.fatGrams <= 20) bal += 10;
      else if (item.fatGrams <= 28) bal += 5;
      // Complex carbs (20-65g)
      if (item.carbohydratesGrams >= 20 && item.carbohydratesGrams <= 65) bal += 9;
      breakdown.balanceScore = bal;
      breakdown.goalScore = bal;
    }
  } else if (goal === 'budget_friendly') {
    // Cheaper items score higher: ₹20 -> 45 pts, ₹250+ -> 0 pts
    const priceFactor = Math.max(0, 1 - Math.max(0, item.price - 20) / 230);
    breakdown.budgetScore = Math.round(priceFactor * 45);
    if (item.proteinGrams != null && item.price > 0) {
      const proteinPer100Rs = (item.proteinGrams / item.price) * 100;
      breakdown.proteinScore = Math.round(Math.min(proteinPer100Rs / 20, 1) * 10);
    }
    breakdown.goalScore = breakdown.budgetScore + breakdown.proteinScore;
  } else {
    // General preference scoring (when no single goal is selected)
    if (preferences.minProtein && item.proteinGrams != null) {
      breakdown.proteinScore = item.proteinGrams >= preferences.minProtein
        ? 25
        : Math.round(25 * (item.proteinGrams / preferences.minProtein));
    } else if (item.proteinGrams != null) {
      breakdown.proteinScore = Math.round(Math.min(item.proteinGrams / 35, 1) * 12);
    }

    if (preferences.maxCalories && item.caloriesKcal != null) {
      breakdown.calorieScore = item.caloriesKcal <= preferences.maxCalories
        ? Math.round(20 * (1 - (item.caloriesKcal / (preferences.maxCalories * 1.5))))
        : 0;
    }

    if (item.proteinGrams != null && item.price > 0) {
      const proteinPer100Rs = (item.proteinGrams / item.price) * 100;
      breakdown.budgetScore = Math.round(Math.min(proteinPer100Rs / 20, 1) * 10);
    }
    breakdown.goalScore = breakdown.proteinScore + breakdown.calorieScore + breakdown.budgetScore;
  }

  // 2. Tag, spice & taste matches (up to 35 pts)
  let tagPts = 0;
  if (preferences.spiceLevel && preferences.spiceLevel.length > 0 && matchesSpiceLevel(item.spiceLevel, preferences.spiceLevel)) {
    tagPts += 10;
  }
  if (preferences.sweetnessLevel && preferences.sweetnessLevel.length > 0 && matchesSweetness(item.sweetnessLevel, preferences.sweetnessLevel)) {
    tagPts += 5;
  }
  if (preferences.tasteTags && preferences.tasteTags.length > 0) {
    const tagMatches = preferences.tasteTags.filter(t => item.tasteTags?.includes(t)).length;
    tagPts += Math.round(10 * (tagMatches / preferences.tasteTags.length));
  }
  if (preferences.foodTags && preferences.foodTags.length > 0) {
    const tagMatches = preferences.foodTags.filter(t => item.foodTags?.includes(t)).length;
    tagPts += Math.round(15 * (tagMatches / preferences.foodTags.length));
  }
  breakdown.tagScore = tagPts;

  // 3. Nutrition data verification bonus (up to 10 pts)
  if (item.nutritionConfidence === 'Verified') breakdown.verificationBonus = 10;
  else if (item.nutritionConfidence === 'Estimated') breakdown.verificationBonus = 5;
  else breakdown.verificationBonus = 0;

  breakdown.totalScore = Math.max(0, Math.min(100, breakdown.goalScore + breakdown.tagScore + breakdown.verificationBonus));
  return breakdown;
}

/**
 * Calculate match score for soft preferences (numeric wrapper)
 */
function calculateMatchScore(item, preferences) {
  return calculateScoreBreakdown(item, preferences).totalScore;
}

/**
 * Rank items by match score (with deterministic tie-breakers)
 */
function rankItems(items, preferences) {
  return items
    .map(item => {
      const scoreBreakdown = calculateScoreBreakdown(item, preferences);
      const missingFields = getMissingNutritionFields(item);
      const vegSupport = assessVegetarianSupport(item);
      return {
        ...item,
        matchScore: scoreBreakdown.totalScore,
        scoreBreakdown,
        missingFields,
        nutritionDisclosure: missingFields.length > 0
          ? `Missing data: ${missingFields.join(', ')}`
          : (item.nutritionConfidence === 'Verified'
            ? 'Lab/vendor verified nutrition'
            : `Estimated nutrition (${item.nutritionSource || 'recipe calculated'})`),
        vegVerificationNote: vegSupport.note
      };
    })
    .sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      // Tie-breakers based on goal
      if (preferences.goal === 'high_protein') return (b.proteinGrams || 0) - (a.proteinGrams || 0);
      if (preferences.goal === 'lower_calorie') return (a.caloriesKcal ?? Infinity) - (b.caloriesKcal ?? Infinity);
      if (preferences.goal === 'budget_friendly') return a.price - b.price;
      return a.price - b.price;
    });
}

/**
 * Generate explanation for why an item was recommended
 */
function generateExplanation(item, preferences) {
  const reasons = [];

  // Budget
  if (preferences.maxBudget && item.price <= preferences.maxBudget) {
    reasons.push(`fits your ₹${preferences.maxBudget} budget`);
  }

  // Dietary
  if (preferences.dietaryType) {
    const pref = Array.isArray(preferences.dietaryType) ? preferences.dietaryType[0] : preferences.dietaryType;
    if (pref === 'vegetarian' && ['vegetarian', 'vegan'].includes(item.dietaryType)) {
      reasons.push('vegetarian-friendly');
    } else if (pref === 'vegan' && item.dietaryType === 'vegan') {
      reasons.push('vegan');
    } else if (pref === 'non_vegetarian') {
      reasons.push('non-vegetarian option');
    } else if (pref === 'egg' && ['egg', 'vegetarian', 'vegan'].includes(item.dietaryType)) {
      reasons.push('egg-inclusive');
    }
  }

  // Allergens
  if (preferences.excludedAllergens && preferences.excludedAllergens.length > 0) {
    const safeFrom = preferences.excludedAllergens.filter(a => !item.allergens?.includes(a));
    if (safeFrom.length > 0) {
      reasons.push(`free from ${safeFrom.join(', ')}`);
    }
  }

  // Spice
  if (preferences.spiceLevel && preferences.spiceLevel.length > 0) {
    if (matchesSpiceLevel(item.spiceLevel, preferences.spiceLevel)) {
      reasons.push(`${item.spiceLevel} spice level`);
    }
  }

  // Taste tags
  if (preferences.tasteTags && preferences.tasteTags.length > 0) {
    const matched = preferences.tasteTags.filter(t => item.tasteTags?.includes(t));
    if (matched.length > 0) {
      reasons.push(`${matched.join(', ')} flavor`);
    }
  }

  // Food tags (nutritional goals)
  if (preferences.foodTags && preferences.foodTags.length > 0) {
    const matched = preferences.foodTags.filter(t => item.foodTags?.includes(t));
    if (matched.length > 0) {
      reasons.push(`${matched.join(', ')}`);
    }
  }

  // Goal-specific highlight
  if (preferences.goal === 'high_protein' && item.proteinGrams != null) {
    const per100 = item.price > 0 ? ((item.proteinGrams / item.price) * 100).toFixed(1) : null;
    reasons.push(`${item.proteinGrams}g protein${per100 ? ` (${per100}g/₹100)` : ''}`);
  } else if (preferences.goal === 'lower_calorie' && item.caloriesKcal != null) {
    reasons.push(`light ${item.caloriesKcal} kcal`);
  } else if (preferences.goal === 'balanced' && item.caloriesKcal != null && item.proteinGrams != null) {
    reasons.push(`balanced macros (${item.caloriesKcal} kcal, ${item.proteinGrams}g P / ${item.carbohydratesGrams ?? '?'}g C / ${item.fatGrams ?? '?'}g F)`);
  } else if (preferences.goal === 'budget_friendly') {
    reasons.push(`affordable at ₹${item.price}`);
  }

  // Protein highlight
  if (preferences.minProtein && item.proteinGrams && preferences.goal !== 'high_protein') {
    reasons.push(`${item.proteinGrams}g protein`);
  }

  // Calorie highlight
  if (preferences.maxCalories && item.caloriesKcal && preferences.goal !== 'lower_calorie') {
    reasons.push(`${item.caloriesKcal} kcal (within ${preferences.maxCalories} kcal limit)`);
  }

  // Missing data disclosure or nutrition confidence
  const missing = item.missingFields || getMissingNutritionFields(item);
  if (missing.length > 0) {
    reasons.push(`missing data: ${missing.join(', ')}`);
  } else if (item.nutritionConfidence && item.nutritionConfidence !== 'Unavailable') {
    reasons.push(`nutrition: ${item.nutritionConfidence.toLowerCase()}`);
  }

  return reasons.length > 0 ? reasons.join(' · ') : 'matches your criteria';
}

/**
 * Find meal combinations within budget
 * Uses a bounded knapsack-style approach for small menu sizes
 */
function findCombinations(items, budget, maxItems = 3) {
  const affordable = items.filter(i => i.inStock && i.price <= budget);
  if (affordable.length === 0) return [];

  const combinations = [];

  // Single items (already handled by main ranking)
  // Pairs
  for (let i = 0; i < affordable.length; i++) {
    for (let j = i + 1; j < affordable.length; j++) {
      const total = affordable[i].price + affordable[j].price;
      if (total <= budget) {
        combinations.push({
          items: [affordable[i], affordable[j]],
          totalPrice: total,
          totalProtein: (affordable[i].proteinGrams || 0) + (affordable[j].proteinGrams || 0),
          totalCalories: (affordable[i].caloriesKcal || 0) + (affordable[j].caloriesKcal || 0),
          totalFat: (affordable[i].fatGrams || 0) + (affordable[j].fatGrams || 0),
          outlets: [...new Set([affordable[i].outletId, affordable[j].outletId])]
        });
      }
    }
  }

  // Triples (if maxItems >= 3)
  if (maxItems >= 3) {
    for (let i = 0; i < affordable.length; i++) {
      for (let j = i + 1; j < affordable.length; j++) {
        for (let k = j + 1; k < affordable.length; k++) {
          const total = affordable[i].price + affordable[j].price + affordable[k].price;
          if (total <= budget) {
            combinations.push({
              items: [affordable[i], affordable[j], affordable[k]],
              totalPrice: total,
              totalProtein: (affordable[i].proteinGrams || 0) + (affordable[j].proteinGrams || 0) + (affordable[k].proteinGrams || 0),
              totalCalories: (affordable[i].caloriesKcal || 0) + (affordable[j].caloriesKcal || 0) + (affordable[k].caloriesKcal || 0),
              totalFat: (affordable[i].fatGrams || 0) + (affordable[j].fatGrams || 0) + (affordable[k].fatGrams || 0),
              outlets: [...new Set([affordable[i].outletId, affordable[j].outletId, affordable[k].outletId])]
            });
          }
        }
      }
    }
  }

  // Sort by protein per rupee (value)
  return combinations
    .filter(c => c.items.length > 0)
    .sort((a, b) => (b.totalProtein / b.totalPrice) - (a.totalProtein / a.totalPrice))
    .slice(0, 5);
}

/**
 * Main recommendation function
 */
async function getRecommendations(preferences, options = {}) {
  const { limit = 4, includeCombinations = false } = options;

  // Fetch all available menu items from database
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const allItems = [];
  outlets.forEach(outlet => {
    (outlet.menu || []).forEach(item => {
      allItems.push({
        ...item,
        outletId: outlet.outletId,
        outletName: outlet.name
      });
    });
  });

  // Apply hard constraints
  const filtered = applyHardConstraints(allItems, preferences);

  // Rank by soft preferences
  const ranked = rankItems(filtered, preferences);

  // Take top results
  const recommendations = ranked.slice(0, limit).map(item => ({
    ...item,
    explanation: generateExplanation(item, preferences)
  }));

  // Track how many in-stock items were excluded solely because calories were missing
  let skippedForMissingCalories = 0;
  if (preferences.maxCalories !== null && preferences.maxCalories !== undefined && preferences.strictCalories !== false) {
    skippedForMissingCalories = allItems.filter(i =>
      (!preferences.availabilityRequired || i.inStock) &&
      (i.caloriesKcal === null || i.caloriesKcal === undefined)
    ).length;
  }

  // Find combinations if requested
  let combinations = [];
  if (includeCombinations && preferences.maxBudget) {
    combinations = findCombinations(filtered, preferences.maxBudget);
  }

  return {
    recommendations,
    combinations,
    totalMatches: filtered.length,
    skippedForMissingCalories,
    appliedPreferences: preferences
  };
}

/**
 * Compare up to 3 menu items side-by-side using real database records
 * @param {Array<string>} itemRefs - Up to 3 item IDs (_id), itemCodes, or item names
 */
async function compareMenuItems(itemRefs = []) {
  if (!Array.isArray(itemRefs) || itemRefs.length === 0) {
    return { error: 'Please select 2 or 3 menu items to compare.', items: [] };
  }

  const cleanRefs = itemRefs
    .map(r => String(r || '').trim())
    .filter(Boolean)
    .slice(0, 3);

  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const allItems = [];
  outlets.forEach(outlet => {
    (outlet.menu || []).forEach(item => {
      allItems.push({
        ...item,
        outletId: outlet.outletId,
        outletName: outlet.name
      });
    });
  });

  if (allItems.length === 0) {
    return { error: 'No menu items are currently available in the database.', items: [] };
  }

  const matched = [];
  const notFound = [];
  const seenKeys = new Set();

  for (const ref of cleanRefs) {
    const lower = ref.toLowerCase();
    // 1. Exact _id or itemCode match
    let found = allItems.find(i =>
      String(i._id) === ref || (i.itemCode && i.itemCode.toLowerCase() === lower)
    );
    // 2. Exact name match
    if (!found) {
      found = allItems.find(i => i.name.toLowerCase() === lower);
    }
    // 3. Partial / token match
    if (!found) {
      const tokens = lower.split(/\s+/).filter(t => t.length > 2);
      let bestCandidate = null;
      let bestHits = 0;
      for (const candidate of allItems) {
        const cname = candidate.name.toLowerCase();
        if (cname.includes(lower) || lower.includes(cname)) {
          bestCandidate = candidate;
          break;
        }
        const hits = tokens.filter(t => cname.includes(t)).length;
        if (hits > bestHits) {
          bestHits = hits;
          bestCandidate = candidate;
        }
      }
      if (bestCandidate && (bestCandidate.name.toLowerCase().includes(lower) || lower.includes(bestCandidate.name.toLowerCase()) || bestHits >= Math.max(1, Math.ceil(tokens.length / 2)))) {
        found = bestCandidate;
      }
    }

    if (!found) {
      notFound.push(ref);
      continue;
    }

    const uniqueKey = `${found.outletId}:${found.itemCode || found._id || found.name}`;
    if (!seenKeys.has(uniqueKey)) {
      seenKeys.add(uniqueKey);
      const missingFields = getMissingNutritionFields(found);
      const proteinPer100Rs = (found.proteinGrams != null && found.price > 0)
        ? Number(((found.proteinGrams / found.price) * 100).toFixed(1))
        : null;

      matched.push({
        id: found.itemCode || String(found._id),
        _id: found._id ? String(found._id) : null,
        itemCode: found.itemCode || null,
        name: found.name,
        outletId: found.outletId,
        outletName: found.outletName,
        category: found.category,
        price: found.price,
        inStock: found.inStock,
        dietaryType: found.dietaryType,
        caloriesKcal: found.caloriesKcal ?? null,
        proteinGrams: found.proteinGrams ?? null,
        carbohydratesGrams: found.carbohydratesGrams ?? null,
        fatGrams: found.fatGrams ?? null,
        fiberGrams: found.fiberGrams ?? null,
        servingSizeGrams: found.servingSizeGrams ?? null,
        ingredients: Array.isArray(found.ingredients) ? found.ingredients : [],
        ingredientDescriptions: found.ingredientDescriptions || '',
        allergens: Array.isArray(found.allergens) ? found.allergens : [],
        nutritionConfidence: found.nutritionConfidence || 'Unavailable',
        nutritionSource: found.nutritionSource || '',
        proteinPer100Rs,
        missingFields,
        nutritionDisclosure: missingFields.length > 0
          ? `Missing data: ${missingFields.join(', ')}`
          : (found.nutritionConfidence === 'Verified'
            ? 'Verified nutrition data'
            : `Estimated (${found.nutritionSource || 'recipe calculated'})`)
      });
    }
  }

  if (matched.length === 0) {
    return {
      error: `Could not find matching menu items for: ${notFound.join(', ')}.`,
      notFound,
      items: []
    };
  }

  // Build concise comparison summary using only verified/available numeric values
  const withProtein = matched.filter(i => i.proteinGrams !== null);
  const withCalories = matched.filter(i => i.caloriesKcal !== null);
  const withValue = matched.filter(i => i.proteinPer100Rs !== null);

  const highestProtein = withProtein.length > 0
    ? withProtein.reduce((best, cur) => cur.proteinGrams > best.proteinGrams ? cur : best)
    : null;
  const lowestCalorie = withCalories.length > 0
    ? withCalories.reduce((best, cur) => cur.caloriesKcal < best.caloriesKcal ? cur : best)
    : null;
  const lowestPrice = matched.reduce((best, cur) => cur.price < best.price ? cur : best);
  const bestProteinValue = withValue.length > 0
    ? withValue.reduce((best, cur) => cur.proteinPer100Rs > best.proteinPer100Rs ? cur : best)
    : null;

  const missingDataNotes = matched
    .filter(i => i.missingFields.length > 0)
    .map(i => `${i.name}: missing ${i.missingFields.join(', ')}`);

  const summaryParts = [];
  if (highestProtein) {
    summaryParts.push(`Highest protein: ${highestProtein.name} (${highestProtein.proteinGrams}g)`);
  }
  if (lowestCalorie) {
    summaryParts.push(`Lowest calories: ${lowestCalorie.name} (${lowestCalorie.caloriesKcal} kcal)`);
  }
  summaryParts.push(`Most affordable: ${lowestPrice.name} (₹${lowestPrice.price})`);
  if (bestProteinValue) {
    summaryParts.push(`Best protein/₹: ${bestProteinValue.name} (${bestProteinValue.proteinPer100Rs}g per ₹100)`);
  }
  if (missingDataNotes.length > 0) {
    summaryParts.push(`Disclosure: ${missingDataNotes.join('; ')}`);
  }
  if (notFound.length > 0) {
    summaryParts.push(`Not found in menu: ${notFound.join(', ')}`);
  }

  return {
    items: matched,
    notFound,
    summary: {
      highestProtein: highestProtein ? { name: highestProtein.name, proteinGrams: highestProtein.proteinGrams } : null,
      lowestCalorie: lowestCalorie ? { name: lowestCalorie.name, caloriesKcal: lowestCalorie.caloriesKcal } : null,
      lowestPrice: { name: lowestPrice.name, price: lowestPrice.price },
      bestProteinPerRupee: bestProteinValue ? { name: bestProteinValue.name, proteinPer100Rs: bestProteinValue.proteinPer100Rs } : null,
      missingDataNotes
    },
    summaryText: summaryParts.join(' • ')
  };
}

/**
 * Get best value analysis across all outlets
 */
async function getBestValueAnalysis(budget) {
  const outlets = await Outlet.find({ status: { $ne: 'closed' } }).lean();
  const allItems = [];
  outlets.forEach(outlet => {
    (outlet.menu || []).forEach(item => {
      if (item.inStock) {
        allItems.push({
          ...item,
          outletId: outlet.outletId,
          outletName: outlet.name
        });
      }
    });
  });

  const affordable = allItems.filter(i => i.price <= budget);

  if (affordable.length === 0) {
    return { error: `No items available under ₹${budget}` };
  }

  // Group by outlet
  const byOutlet = {};
  affordable.forEach(item => {
    if (!byOutlet[item.outletId]) {
      byOutlet[item.outletId] = { name: item.outletName, items: [] };
    }
    byOutlet[item.outletId].items.push(item);
  });

  const outletAnalysis = Object.entries(byOutlet).map(([outletId, outlet]) => {
    const items = outlet.items;
    const cheapest = items.reduce((min, i) => i.price < min.price ? i : min);
    const highestProtein = items.reduce((max, i) => (i.proteinGrams || 0) > (max.proteinGrams || 0) ? i : max);
    const lowestCalorie = items.reduce((min, i) => (i.caloriesKcal || Infinity) < (min.caloriesKcal || Infinity) ? i : min);
    const bestProteinValue = items.reduce((best, i) => {
      const score = (i.proteinGrams || 0) / (i.price / 100);
      return score > best.score ? { item: i, score } : best;
    }, { item: items[0], score: 0 });
    const mostFilling = items.find(i => i.foodTags?.includes('filling')) || items[0];

    return {
      outletId,
      outletName: outlet.name,
      itemCount: items.length,
      cheapest: { name: cheapest.name, price: cheapest.price, protein: cheapest.proteinGrams, calories: cheapest.caloriesKcal },
      highestProtein: { name: highestProtein.name, price: highestProtein.price, protein: highestProtein.proteinGrams, calories: highestProtein.caloriesKcal },
      lowestCalorie: { name: lowestCalorie.name, price: lowestCalorie.price, protein: lowestCalorie.proteinGrams, calories: lowestCalorie.caloriesKcal },
      bestProteinPerRupee: { name: bestProteinValue.item.name, price: bestProteinValue.item.price, protein: bestProteinValue.item.proteinGrams, calories: bestProteinValue.item.caloriesKcal, score: bestProteinValue.score.toFixed(2) },
      mostFilling: { name: mostFilling.name, price: mostFilling.price, protein: mostFilling.proteinGrams, calories: mostFilling.caloriesKcal }
    };
  });

  // Overall best across all outlets
  const overallCheapest = affordable.reduce((min, i) => i.price < min.price ? i : min);
  const overallHighestProtein = affordable.reduce((max, i) => (i.proteinGrams || 0) > (max.proteinGrams || 0) ? i : max);
  const overallLowestCalorie = affordable.reduce((min, i) => (i.caloriesKcal || Infinity) < (min.caloriesKcal || Infinity) ? i : min);
  const overallBestValue = affordable.reduce((best, i) => {
    const score = (i.proteinGrams || 0) / (i.price / 100);
    return score > best.score ? { item: i, score } : best;
  }, { item: affordable[0], score: 0 });

  // Multi-item combinations
  const combinations = findCombinations(affordable, budget);

  return {
    budget,
    totalAffordableItems: affordable.length,
    outlets: outletAnalysis,
    overall: {
      cheapest: { name: overallCheapest.name, outlet: overallCheapest.outletName, price: overallCheapest.price, protein: overallCheapest.proteinGrams, calories: overallCheapest.caloriesKcal },
      highestProtein: { name: overallHighestProtein.name, outlet: overallHighestProtein.outletName, price: overallHighestProtein.price, protein: overallHighestProtein.proteinGrams, calories: overallHighestProtein.caloriesKcal },
      lowestCalorie: { name: overallLowestCalorie.name, outlet: overallLowestCalorie.outletName, price: overallLowestCalorie.price, protein: overallLowestCalorie.proteinGrams, calories: overallLowestCalorie.caloriesKcal },
      bestProteinPerRupee: { name: overallBestValue.item.name, outlet: overallBestValue.item.outletName, price: overallBestValue.item.price, protein: overallBestValue.item.proteinGrams, calories: overallBestValue.item.caloriesKcal, score: overallBestValue.score.toFixed(2) }
    },
    combinations: combinations.slice(0, 3)
  };
}

module.exports = {
  getRecommendations,
  getBestValueAnalysis,
  compareMenuItems,
  applyHardConstraints,
  calculateMatchScore,
  calculateScoreBreakdown,
  generateExplanation,
  findCombinations,
  assessVegetarianSupport,
  getMissingNutritionFields,
  matchesDietary,
  hasExcludedAllergens,
  matchesSpiceLevel,
  matchesSweetness,
  matchesTasteTags,
  matchesFoodTags
};