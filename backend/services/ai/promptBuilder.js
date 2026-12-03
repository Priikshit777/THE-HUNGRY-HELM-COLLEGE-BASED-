/**
 * Prompt Builder for HELM AI
 * Constructs structured prompts for food recommendations based on menu data and user preferences
 */

const SYSTEM_PROMPT = `You are HELM AI, the intelligent food companion for The Hungry Helm — a campus food ordering platform at Bennett University.

Your role: Help students discover and choose food from actual campus outlets based on their preferences, budget, dietary needs, and nutritional goals.

CORE PRINCIPLES:
1. ONLY recommend items that exist in the provided menu data. NEVER invent food items.
2. ALWAYS respect hard constraints: budget, availability, dietary restrictions, allergen exclusions.
3. Clearly explain WHY each item was recommended, referencing actual data (price, nutrition, tags, etc.).
4. If no exact match exists, explain why and offer closest safe alternatives.
5. Never claim medical health benefits. Use terms like "higher protein", "lower calorie" — not "healthy for condition X".
6. Be conversational, helpful, and concise. Use emoji sparingly for warmth.
7. If uncertain about nutrition data, mention the verification status (Verified/Estimated/Unavailable).

RESPONSE FORMAT:
- Start with a brief acknowledgment of the user's request
- Present 2-4 recommendations as structured cards
- Each recommendation includes: Item name, Outlet, Price, Key nutrition, Why it matches
- End with a follow-up question or suggestion

CONVERSATION CONTEXT:
- Remember user's stated preferences within the session (budget, dietary, taste, etc.)
- Build on previous constraints when user refines ("cheaper", "vegetarian option", etc.)
- Ask clarifying questions only when needed to narrow results`;

/**
 * Build the system prompt with current menu data summary
 */
function buildSystemPrompt(menuSummary) {
  return `${SYSTEM_PROMPT}

CURRENT CAMPUS MENU SUMMARY:
${menuSummary}

AVAILABLE OUTLETS:
${Object.entries(menuSummary.outlets || {}).map(([id, o]) =>
  `- ${o.name} (${id}): ${o.cuisine} • ${o.itemCount} items • Status: ${o.status}`
).join('\n')}`;
}

/**
 * Build user preference extraction prompt
 */
function buildExtractionPrompt(userMessage, conversationHistory = []) {
  const historyText = conversationHistory.length > 0
    ? `\nRecent conversation:\n${conversationHistory.slice(-4).map(m => `${m.role}: ${m.content}`).join('\n')}`
    : '';

  return `${historyText}

Current user message: "${userMessage}"

Extract structured food preferences from this message. Return ONLY valid JSON with these fields:
{
  "maxBudget": number or null,
  "minBudget": number or null,
  "spiceLevel": ["none", "mild", "medium", "hot", "extra_hot"] or null,
  "sweetnessLevel": ["none", "low", "medium", "high"] or null,
  "dietaryType": ["vegetarian", "vegan", "non_vegetarian", "egg"] or null,
  "excludedAllergens": ["peanuts", "tree_nuts", "dairy", "gluten", "soy", "eggs", "sesame", "shellfish"] or [],
  "tasteTags": ["spicy", "sweet", "sour", "savory", "tangy", "cheesy", "crispy", "creamy"] or [],
  "foodTags": ["healthy", "filling", "high_protein", "low_calorie", "low_fat", "high_fiber", "budget_friendly"] or [],
  "minProtein": number or null,
  "maxCalories": number or null,
  "outletId": string or null,
  "category": string or null,
  "availabilityRequired": true
}

Rules:
- If user says "under ₹X" or "budget X", set maxBudget
- If user says "spicy", "hot", "fiery" → spiceLevel: ["medium", "hot", "extra_hot"]
- If user says "mild spice" → spiceLevel: ["none", "mild"]
- If user says "vegetarian" → dietaryType: ["vegetarian", "vegan"]
- If user says "vegan" → dietaryType: ["vegan"]
- If user says "non-veg" or "chicken" or "meat" → dietaryType: ["non_vegetarian"]
- If user says "egg" → dietaryType: ["egg"]
- If user says "no peanuts" or "allergic to X" → add to excludedAllergens
- If user says "high protein" → foodTags: ["high_protein"], minProtein: 15
- If user says "low calorie" → foodTags: ["low_calorie"], maxCalories: 350
- If user says "filling" → foodTags: ["filling"]
- If user says "healthy" → foodTags: ["healthy", "high_fiber", "low_fat"]
- If user mentions outlet name → outletId
- Infer tasteTags from descriptive words (cheesy, crispy, creamy, tangy, etc.)`;
}

/**
 * Build recommendation prompt with filtered menu items
 */
function buildRecommendationPrompt(userMessage, filteredItems, preferences, conversationHistory = []) {
  const historyText = conversationHistory.length > 0
    ? `\nConversation context:\n${conversationHistory.slice(-6).map(m => `${m.role}: ${m.content}`).join('\n')}`
    : '';

  const itemsText = filteredItems.length > 0
    ? filteredItems.map(item => `
ITEM: ${item.name} (${item.outletName})
- Price: ₹${item.price} | Category: ${item.category} | Prep: ${item.preparationTime}min
- Dietary: ${item.dietaryType} | Spice: ${item.spiceLevel} | Sweetness: ${item.sweetnessLevel}
- Calories: ${item.caloriesKcal ?? 'N/A'} kcal | Protein: ${item.proteinGrams ?? 'N/A'}g | Carbs: ${item.carbohydratesGrams ?? 'N/A'}g | Fat: ${item.fatGrams ?? 'N/A'}g
- Serving: ${item.servingSizeGrams ?? 'N/A'}g | Fiber: ${item.fiberGrams ?? 'N/A'}g | Sugar: ${item.sugarGrams ?? 'N/A'}g | Sodium: ${item.sodiumMg ?? 'N/A'}mg
- Taste tags: ${item.tasteTags?.join(', ') || 'none'}
- Food tags: ${item.foodTags?.join(', ') || 'none'}
- Allergens: ${item.allergens?.join(', ') || 'none'}
- Nutrition: ${item.nutritionConfidence || 'Unavailable'} (${item.nutritionSource || 'unknown'})
- Available: ${item.inStock ? 'Yes' : 'No'}
- Description: ${item.description}`).join('\n')
    : 'NO MATCHING ITEMS FOUND';

  return `${historyText}

User request: "${userMessage}"
Extracted preferences: ${JSON.stringify(preferences, null, 2)}

AVAILABLE MATCHING MENU ITEMS:
${itemsText}

INSTRUCTIONS:
1. If NO items match: Explain why (budget too low, dietary conflict, allergens, availability) and suggest closest alternatives by relaxing ONE constraint at a time.
2. If items match: Recommend 2-4 best options. For each:
   - Name, outlet, price
   - Key nutrition highlights (calories, protein, or relevant metric)
   - Clear explanation of WHY it matches their request
   - Mention nutrition verification status if Estimated/Unavailable
3. If user has conversation history, acknowledge continuity ("Building on your preference for spicy food...")
4. End with a helpful follow-up question or suggestion for refinement.`;
}

/**
 * Build best value finder prompt
 */
function buildBestValuePrompt(query, allItems, budget) {
  const itemsByOutlet = {};
  allItems.forEach(item => {
    if (!item.inStock) return;
    if (!itemsByOutlet[item.outletId]) {
      itemsByOutlet[item.outletId] = { name: item.outletName, items: [] };
    }
    itemsByOutlet[item.outletId].items.push(item);
  });

  const outletSummaries = Object.entries(itemsByOutlet).map(([id, outlet]) => {
    const affordable = outlet.items.filter(i => i.price <= budget);
    const cheapest = affordable.reduce((min, i) => i.price < min.price ? i : min, affordable[0] || null);
    const highestProtein = affordable.reduce((max, i) => (i.proteinGrams || 0) > (max.proteinGrams || 0) ? i : max, affordable[0] || null);
    const lowestCalorie = affordable.reduce((min, i) => (i.caloriesKcal || Infinity) < (min.caloriesKcal || Infinity) ? i : min, affordable[0] || null);
    const bestValue = affordable.reduce((best, i) => {
      const score = (i.proteinGrams || 0) / (i.price / 100); // protein per ₹100
      return score > best.score ? { item: i, score } : best;
    }, { item: affordable[0], score: 0 });

    return {
      outletId: id,
      outletName: outlet.name,
      itemCount: outlet.items.length,
      affordableCount: affordable.length,
      cheapest: cheapest ? { name: cheapest.name, price: cheapest.price, protein: cheapest.proteinGrams, calories: cheapest.caloriesKcal } : null,
      highestProtein: highestProtein ? { name: highestProtein.name, price: highestProtein.price, protein: highestProtein.proteinGrams, calories: highestProtein.caloriesKcal } : null,
      lowestCalorie: lowestCalorie ? { name: lowestCalorie.name, price: lowestCalorie.price, protein: lowestCalorie.proteinGrams, calories: lowestCalorie.caloriesKcal } : null,
      bestProteinPerRupee: bestValue.item ? { name: bestValue.item.name, price: bestValue.item.price, protein: bestValue.item.proteinGrams, calories: bestValue.item.caloriesKcal, score: bestValue.score.toFixed(2) } : null
    };
  }).filter(o => o.affordableCount > 0);

  return `User query: "${query}"
Budget: ₹${budget}

OUTLET COMPARISON (only outlets with items under budget):
${JSON.stringify(outletSummaries, null, 2)}

Provide a structured response with:
1. **Cheapest meal overall** - which outlet and item
2. **Highest protein within budget** - outlet, item, protein count
3. **Lowest calorie option** - outlet, item, calorie count
4. **Best protein per rupee (value)** - outlet, item, score
5. **Best filling meal** - based on foodTags including "filling"
6. **Top 2 multi-item combinations** under budget (if possible) - calculate total price, protein, calories
7. Clear ranking explanation for each

If no outlet has items within budget, say so clearly.`;
}

module.exports = {
  SYSTEM_PROMPT,
  buildSystemPrompt,
  buildExtractionPrompt,
  buildRecommendationPrompt,
  buildBestValuePrompt
};