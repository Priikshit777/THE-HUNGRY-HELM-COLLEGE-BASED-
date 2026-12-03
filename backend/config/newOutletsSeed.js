/**
 * Six New Campus Outlets & Documented Custom Menus
 * Nutrition values are recipe-calculated estimates based on standard serving portions
 * and ingredient composition (IFCT 2017 / Katori / HF 5K reference baselines).
 * All items carry nutritionConfidence: 'Estimated' and nutritionVerified: false.
 */

const now = new Date();

function item(data) {
  return {
    inStock: true,
    preparationTime: 15,
    nutritionSource: 'recipe_calculated',
    nutritionVerified: false,
    nutritionLastUpdated: now,
    nutritionConfidence: 'Estimated',
    ...data
  };
}

const NEW_OUTLETS_DATA = [
  {
    outletId: 'mb',
    name: 'THE MOMO BOX',
    icon: '🥟',
    cuisine: 'Asian Street Food · Momos · Noodles',
    waitTime: '12–18 min',
    status: 'open',
    color: '#fff1e6',
    dotColor: '#d95d39',
    upiId: 'themomobox@ybl',
    upiName: 'THE MOMO BOX',
    upiQrUrl: '/uploads/qr/mb.png',
    categories: ['Momos', 'Noodles', 'Sides'],
    menu: [
      item({
        itemCode: 'mb1', name: 'Steamed Veg Momos',
        description: '6 pcs steamed dumplings with cabbage, carrot & ginger-garlic filling',
        price: 80, category: 'Momos', isVeg: true, dietaryType: 'vegan', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['refined wheat flour', 'cabbage', 'carrot', 'onion', 'ginger', 'garlic', 'soy sauce', 'black pepper'],
        ingredientDescriptions: 'Recipe assumption: 6 pcs (~180g) thin maida wrapper with steamed mixed vegetables and light oil',
        caloriesKcal: 265, proteinGrams: 7, carbohydratesGrams: 46, fatGrams: 5, fiberGrams: 4, servingSizeGrams: 180,
        tasteTags: ['savory', 'tangy'], foodTags: ['healthy', 'low_calorie', 'budget_friendly'], allergens: ['gluten', 'soy']
      }),
      item({
        itemCode: 'mb2', name: 'Paneer Momos',
        description: '6 pcs steamed dumplings stuffed with spiced crumbled cottage cheese',
        price: 100, category: 'Momos', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['refined wheat flour', 'paneer', 'cabbage', 'onion', 'ginger', 'garlic', 'spices'],
        ingredientDescriptions: 'Recipe assumption: 6 pcs (~190g) containing ~65g paneer crumble and finely chopped aromatics',
        caloriesKcal: 340, proteinGrams: 14, carbohydratesGrams: 42, fatGrams: 12, fiberGrams: 3, servingSizeGrams: 190,
        tasteTags: ['savory', 'creamy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'mb3', name: 'Chicken Momos',
        description: '6 pcs juicy minced chicken dumplings with scallions & red chilli chutney',
        price: 110, category: 'Momos', isVeg: false, dietaryType: 'non_vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['refined wheat flour', 'minced chicken', 'onion', 'spring onion', 'ginger', 'garlic', 'soy sauce'],
        ingredientDescriptions: 'Recipe assumption: 6 pcs (~190g) with ~85g lean minced chicken filling',
        caloriesKcal: 330, proteinGrams: 20, carbohydratesGrams: 38, fatGrams: 10, fiberGrams: 2, servingSizeGrams: 190,
        tasteTags: ['savory', 'spicy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'soy']
      }),
      item({
        itemCode: 'mb4', name: 'Kurkure Momos',
        description: '6 pcs crunchy cornflake-crusted fried veg momos',
        price: 120, category: 'Momos', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['refined wheat flour', 'cornflakes', 'cabbage', 'paneer', 'carrot', 'frying oil', 'spices'],
        ingredientDescriptions: 'Recipe assumption: 6 pcs (~210g) batter-dipped, cornflake-coated, and deep-fried',
        caloriesKcal: 495, proteinGrams: 11, carbohydratesGrams: 56, fatGrams: 25, fiberGrams: 4, servingSizeGrams: 210,
        tasteTags: ['crispy', 'spicy', 'savory'], foodTags: ['filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'mb5', name: 'Tandoori Momos',
        description: '6 pcs char-grilled momos tossed in smoky yogurt-tandoori marinade',
        price: 130, category: 'Momos', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'hot', sweetnessLevel: 'none',
        ingredients: ['refined wheat flour', 'paneer', 'yogurt', 'tandoori masala', 'butter', 'capsicum', 'onion'],
        ingredientDescriptions: 'Recipe assumption: 6 pcs (~210g) marinated in hung curd & spices, roasted and finished with butter',
        caloriesKcal: 410, proteinGrams: 15, carbohydratesGrams: 44, fatGrams: 19, fiberGrams: 3, servingSizeGrams: 210,
        tasteTags: ['spicy', 'savory', 'creamy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'mb6', name: 'Chilli Garlic Noodles',
        description: 'Wok-tossed noodles with burnt garlic, crushed red chillies & veggies',
        price: 125, category: 'Noodles', isVeg: true, dietaryType: 'vegan', spiceLevel: 'hot', sweetnessLevel: 'none',
        ingredients: ['wheat noodles', 'garlic', 'dried red chilli', 'cabbage', 'bell pepper', 'soy sauce', 'vegetable oil'],
        ingredientDescriptions: 'Recipe assumption: 300g cooked wok portion with 1 tbsp cooking oil',
        caloriesKcal: 420, proteinGrams: 10, carbohydratesGrams: 64, fatGrams: 14, fiberGrams: 5, servingSizeGrams: 300,
        tasteTags: ['spicy', 'savory'], foodTags: ['filling'], allergens: ['gluten', 'soy']
      }),
      item({
        itemCode: 'mb7', name: 'Hakka Noodles',
        description: 'Classic street-style stir-fried noodles with julienned vegetables',
        price: 115, category: 'Noodles', isVeg: true, dietaryType: 'vegan', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['wheat noodles', 'cabbage', 'carrot', 'capsicum', 'spring onion', 'soy sauce', 'vinegar', 'oil'],
        ingredientDescriptions: 'Recipe assumption: 300g cooked street-style hakka noodles with mixed vegetables',
        caloriesKcal: 390, proteinGrams: 9, carbohydratesGrams: 62, fatGrams: 12, fiberGrams: 5, servingSizeGrams: 300,
        tasteTags: ['savory'], foodTags: ['filling', 'budget_friendly'], allergens: ['gluten', 'soy']
      }),
      item({
        itemCode: 'mb8', name: 'Veg Manchurian',
        description: 'Crispy vegetable dumplings simmered in tangy soy-garlic gravy',
        price: 130, category: 'Sides', isVeg: true, dietaryType: 'vegan', spiceLevel: 'medium', sweetnessLevel: 'low',
        ingredients: ['cabbage', 'carrot', 'cornflour', 'refined flour', 'garlic', 'soy sauce', 'chilli sauce', 'oil'],
        ingredientDescriptions: 'Recipe assumption: 260g serving (6 fried veg balls + soy-garlic gravy)',
        caloriesKcal: 360, proteinGrams: 7, carbohydratesGrams: 46, fatGrams: 16, fiberGrams: 5, servingSizeGrams: 260,
        tasteTags: ['tangy', 'spicy', 'savory'], foodTags: ['filling'], allergens: ['gluten', 'soy']
      }),
      item({
        itemCode: 'mb9', name: 'Veg Spring Rolls',
        description: '4 pcs crispy golden rolls stuffed with seasoned glass noodles & veggies',
        price: 95, category: 'Sides', isVeg: true, dietaryType: 'vegan', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['spring roll wrapper', 'cabbage', 'carrot', 'capsicum', 'glass noodles', 'soy sauce', 'frying oil'],
        ingredientDescriptions: 'Recipe assumption: 4 halved rolls (~160g) deep-fried',
        caloriesKcal: 340, proteinGrams: 6, carbohydratesGrams: 42, fatGrams: 16, fiberGrams: 4, servingSizeGrams: 160,
        tasteTags: ['crispy', 'savory'], foodTags: ['budget_friendly'], allergens: ['gluten', 'soy']
      }),
      item({
        itemCode: 'mb10', name: 'Spicy Dipping Sauces Trio',
        description: 'Fiery red momo chutney, garlic mayo & sweet chilli dip',
        price: 30, category: 'Sides', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'hot', sweetnessLevel: 'low',
        ingredients: ['tomato', 'dried red chilli', 'garlic', 'mayonnaise', 'sugar', 'vinegar'],
        ingredientDescriptions: 'Recipe assumption: 75g total across 3 small dipping cups',
        caloriesKcal: 130, proteinGrams: 1, carbohydratesGrams: 9, fatGrams: 10, fiberGrams: 1, servingSizeGrams: 75,
        tasteTags: ['spicy', 'tangy', 'creamy'], foodTags: ['low_calorie', 'budget_friendly'], allergens: ['dairy']
      })
    ]
  },

  {
    outletId: 'b2b',
    name: 'B2B',
    icon: '🍔',
    cuisine: 'Burgers · Sandwiches · Sides',
    waitTime: '10–15 min',
    status: 'open',
    color: '#fef3c7',
    dotColor: '#d97706',
    upiId: 'b2bburgers@ybl',
    upiName: 'B2B Burgers & Sandwiches',
    upiQrUrl: '/uploads/qr/b2b.png',
    categories: ['Burgers', 'Sandwiches', 'Sides', 'Drinks'],
    menu: [
      item({
        itemCode: 'b2b1', name: 'Classic Veg Burger',
        description: 'Crispy herb-potato patty, lettuce, tomato & house mayo in toasted bun',
        price: 85, category: 'Burgers', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['burger bun', 'potato patty', 'peas', 'lettuce', 'tomato', 'onion', 'mayonnaise'],
        ingredientDescriptions: 'Recipe assumption: 185g standard burger with fried veg patty and 15g mayo',
        caloriesKcal: 380, proteinGrams: 9, carbohydratesGrams: 52, fatGrams: 15, fiberGrams: 4, servingSizeGrams: 185,
        tasteTags: ['crispy', 'savory'], foodTags: ['budget_friendly', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'b2b2', name: 'Crispy Chicken Burger',
        description: 'Buttermilk-fried chicken fillet, iceberg lettuce & garlic aioli',
        price: 135, category: 'Burgers', isVeg: false, dietaryType: 'non_vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['burger bun', 'chicken breast fillet', 'flour coating', 'lettuce', 'garlic aioli', 'spices'],
        ingredientDescriptions: 'Recipe assumption: 210g burger with ~100g breaded fried chicken fillet',
        caloriesKcal: 485, proteinGrams: 26, carbohydratesGrams: 44, fatGrams: 22, fiberGrams: 3, servingSizeGrams: 210,
        tasteTags: ['crispy', 'savory', 'spicy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'eggs', 'dairy']
      }),
      item({
        itemCode: 'b2b3', name: 'Paneer Tikka Burger',
        description: 'Grilled tandoori paneer slab with mint mayo & pickled onions',
        price: 125, category: 'Burgers', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['burger bun', 'paneer', 'yogurt marinade', 'mint mayonnaise', 'onion', 'lettuce'],
        ingredientDescriptions: 'Recipe assumption: 200g burger with ~85g grilled paneer tikka slab',
        caloriesKcal: 440, proteinGrams: 19, carbohydratesGrams: 40, fatGrams: 23, fiberGrams: 3, servingSizeGrams: 200,
        tasteTags: ['savory', 'spicy', 'cheesy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'b2b4', name: 'Double Cheese Burger',
        description: 'Double herb-veg patties layered with two cheddar slices & tangy sauce',
        price: 145, category: 'Burgers', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['burger bun', 'veg patties', 'cheddar cheese', 'mustard mayo', 'lettuce', 'pickles'],
        ingredientDescriptions: 'Recipe assumption: 245g double-patty burger with 2 cheese slices (40g)',
        caloriesKcal: 570, proteinGrams: 18, carbohydratesGrams: 54, fatGrams: 31, fiberGrams: 4, servingSizeGrams: 245,
        tasteTags: ['cheesy', 'savory'], foodTags: ['filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'b2b5', name: 'Peri Peri Fries',
        description: 'Golden French fries dusted with spicy African peri-peri seasoning',
        price: 80, category: 'Sides', isVeg: true, dietaryType: 'vegan', spiceLevel: 'hot', sweetnessLevel: 'none',
        ingredients: ['potato', 'vegetable oil', 'peri peri spice mix', 'salt'],
        ingredientDescriptions: 'Recipe assumption: 140g medium portion of deep-fried potato fries',
        caloriesKcal: 350, proteinGrams: 4, carbohydratesGrams: 45, fatGrams: 17, fiberGrams: 4, servingSizeGrams: 140,
        tasteTags: ['crispy', 'spicy'], foodTags: ['budget_friendly'], allergens: []
      }),
      item({
        itemCode: 'b2b6', name: 'Loaded Fries',
        description: 'Crispy fries smothered in liquid cheddar, jalapeños & chipotle drizzle',
        price: 120, category: 'Sides', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['potato', 'cheddar cheese sauce', 'jalapenos', 'chipotle mayo', 'spring onion', 'oil'],
        ingredientDescriptions: 'Recipe assumption: 200g fries topped with 50g cheese sauce & chipotle mayo',
        caloriesKcal: 490, proteinGrams: 9, carbohydratesGrams: 49, fatGrams: 28, fiberGrams: 4, servingSizeGrams: 200,
        tasteTags: ['cheesy', 'crispy', 'creamy'], foodTags: ['filling'], allergens: ['dairy']
      }),
      item({
        itemCode: 'b2b7', name: 'Grilled Veg Sandwich',
        description: 'Toasted jumbo bread with cucumber, tomato, capsicum, cheese & mint chutney',
        price: 90, category: 'Sandwiches', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['bread', 'butter', 'cheese', 'cucumber', 'tomato', 'capsicum', 'mint chutney'],
        ingredientDescriptions: 'Recipe assumption: 190g 2-slice grilled sandwich with 20g cheese & butter',
        caloriesKcal: 330, proteinGrams: 11, carbohydratesGrams: 40, fatGrams: 14, fiberGrams: 4, servingSizeGrams: 190,
        tasteTags: ['crispy', 'cheesy', 'savory'], foodTags: ['budget_friendly', 'healthy'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'b2b8', name: 'Club Sandwich',
        description: 'Triple-decker toasted sandwich with grilled paneer/veggies, coleslaw & cheese',
        price: 135, category: 'Sandwiches', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['bread', 'paneer', 'cheese', 'cabbage', 'carrot', 'mayonnaise', 'butter'],
        ingredientDescriptions: 'Recipe assumption: 260g triple-decker sandwich cut into 4 quarters',
        caloriesKcal: 470, proteinGrams: 18, carbohydratesGrams: 48, fatGrams: 22, fiberGrams: 4, servingSizeGrams: 260,
        tasteTags: ['crispy', 'creamy', 'cheesy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'b2b9', name: 'Garlic Bread',
        description: '4 pcs oven-baked baguette slices brushed with herb-garlic butter & mozzarella',
        price: 95, category: 'Sides', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'none',
        ingredients: ['baguette bread', 'butter', 'garlic', 'mozzarella cheese', 'oregano'],
        ingredientDescriptions: 'Recipe assumption: 4 slices (~140g) baked with garlic butter and mozzarella',
        caloriesKcal: 340, proteinGrams: 10, carbohydratesGrams: 38, fatGrams: 16, fiberGrams: 2, servingSizeGrams: 140,
        tasteTags: ['cheesy', 'savory', 'crispy'], foodTags: ['budget_friendly'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'b2b10', name: 'Classic Cold Coffee',
        description: 'Chilled blended espresso with toned milk & light cocoa dust',
        price: 90, category: 'Drinks', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'medium',
        ingredients: ['milk', 'espresso coffee', 'sugar', 'ice', 'cocoa powder'],
        ingredientDescriptions: 'Recipe assumption: 300ml glass with 220ml milk and 15g sugar',
        caloriesKcal: 195, proteinGrams: 7, carbohydratesGrams: 28, fatGrams: 6, fiberGrams: 0, servingSizeGrams: 300,
        tasteTags: ['sweet', 'creamy'], foodTags: ['low_calorie', 'budget_friendly'], allergens: ['dairy']
      })
    ]
  },

  {
    outletId: 'bbb',
    name: 'Big Bear Bites',
    icon: '🐻',
    cuisine: 'Comfort Food · Rice Bowls · Wraps',
    waitTime: '15–20 min',
    status: 'open',
    color: '#ede9fe',
    dotColor: '#6d28d9',
    upiId: 'bigbearbites@ybl',
    upiName: 'Big Bear Bites',
    upiQrUrl: '/uploads/qr/bbb.png',
    categories: ['Bowls', 'Wraps', 'Comfort Sides'],
    menu: [
      item({
        itemCode: 'bbb1', name: 'Loaded Cheese Fries',
        description: 'Bear-sized portion of crispy fries with double cheddar, olives & ranch',
        price: 130, category: 'Comfort Sides', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['potato', 'cheddar sauce', 'mozzarella', 'black olives', 'ranch dressing', 'oil'],
        ingredientDescriptions: 'Recipe assumption: 230g comfort portion with cheese blend & ranch',
        caloriesKcal: 540, proteinGrams: 11, carbohydratesGrams: 54, fatGrams: 31, fiberGrams: 4, servingSizeGrams: 230,
        tasteTags: ['cheesy', 'creamy', 'crispy'], foodTags: ['filling'], allergens: ['dairy']
      }),
      item({
        itemCode: 'bbb2', name: 'Mexican Rice Bowl',
        description: 'Herb cilantro rice, kidney beans, sweet corn, salsa & sour cream',
        price: 155, category: 'Bowls', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['rice', 'kidney beans', 'sweet corn', 'tomato salsa', 'bell pepper', 'sour cream', 'cheese'],
        ingredientDescriptions: 'Recipe assumption: 340g balanced bowl with 160g cooked rice & 80g beans',
        caloriesKcal: 460, proteinGrams: 15, carbohydratesGrams: 70, fatGrams: 13, fiberGrams: 9, servingSizeGrams: 340,
        tasteTags: ['tangy', 'savory', 'spicy'], foodTags: ['healthy', 'high_fiber', 'filling', 'high_protein'], allergens: ['dairy']
      }),
      item({
        itemCode: 'bbb3', name: 'Paneer Rice Bowl',
        description: 'Grilled spiced paneer cubes over herb rice with sautéed veggies & chipotle sauce',
        price: 170, category: 'Bowls', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['rice', 'paneer', 'bell pepper', 'onion', 'sweet corn', 'chipotle sauce', 'oil'],
        ingredientDescriptions: 'Recipe assumption: 350g bowl with 100g paneer and 160g cooked rice',
        caloriesKcal: 530, proteinGrams: 23, carbohydratesGrams: 58, fatGrams: 22, fiberGrams: 4, servingSizeGrams: 350,
        tasteTags: ['savory', 'creamy', 'spicy'], foodTags: ['high_protein', 'filling'], allergens: ['dairy']
      }),
      item({
        itemCode: 'bbb4', name: 'Chicken Rice Bowl',
        description: 'Char-grilled herb chicken breast over seasoned rice with salsa & garlic dip',
        price: 185, category: 'Bowls', isVeg: false, dietaryType: 'non_vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['rice', 'chicken breast', 'bell pepper', 'sweet corn', 'garlic yogurt sauce', 'spices'],
        ingredientDescriptions: 'Recipe assumption: 360g high-protein bowl with 130g grilled chicken breast & 160g cooked rice',
        caloriesKcal: 510, proteinGrams: 35, carbohydratesGrams: 56, fatGrams: 14, fiberGrams: 4, servingSizeGrams: 360,
        tasteTags: ['savory', 'spicy'], foodTags: ['high_protein', 'filling', 'healthy'], allergens: ['dairy']
      }),
      item({
        itemCode: 'bbb5', name: 'Peri Peri Wrap',
        description: 'Toasted tortilla wrapped around spicy peri-peri paneer, slaw & cheese',
        price: 135, category: 'Wraps', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'hot', sweetnessLevel: 'none',
        ingredients: ['wheat tortilla', 'paneer', 'peri peri sauce', 'cabbage slaw', 'cheddar cheese', 'onion'],
        ingredientDescriptions: 'Recipe assumption: 220g wrap with 75g paneer and 1 tortilla',
        caloriesKcal: 430, proteinGrams: 17, carbohydratesGrams: 44, fatGrams: 20, fiberGrams: 4, servingSizeGrams: 220,
        tasteTags: ['spicy', 'cheesy', 'savory'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'bbb6', name: 'Crispy Chicken Wrap',
        description: 'Crunchy chicken strips, lettuce, tomato & smoky mayo in warm tortilla',
        price: 150, category: 'Wraps', isVeg: false, dietaryType: 'non_vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['wheat tortilla', 'fried chicken strips', 'lettuce', 'tomato', 'smoky mayo'],
        ingredientDescriptions: 'Recipe assumption: 230g wrap with 95g crispy chicken strips',
        caloriesKcal: 470, proteinGrams: 24, carbohydratesGrams: 45, fatGrams: 21, fiberGrams: 3, servingSizeGrams: 230,
        tasteTags: ['crispy', 'savory', 'creamy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy', 'eggs']
      }),
      item({
        itemCode: 'bbb7', name: 'Mac and Cheese',
        description: 'Baked elbow macaroni folded into rich three-cheese béchamel sauce',
        price: 160, category: 'Comfort Sides', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'none',
        ingredients: ['macaroni pasta', 'cheddar cheese', 'mozzarella', 'milk', 'butter', 'wheat flour'],
        ingredientDescriptions: 'Recipe assumption: 270g baked mac and cheese bowl',
        caloriesKcal: 540, proteinGrams: 19, carbohydratesGrams: 55, fatGrams: 27, fiberGrams: 2, servingSizeGrams: 270,
        tasteTags: ['cheesy', 'creamy', 'savory'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'bbb8', name: 'Garlic Cheese Toast',
        description: 'Thick-cut toasted bread topped with mozzarella, garlic butter & chilli flakes',
        price: 90, category: 'Comfort Sides', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['bread', 'mozzarella cheese', 'butter', 'garlic', 'chilli flakes', 'oregano'],
        ingredientDescriptions: 'Recipe assumption: 2 thick slices (~130g) toasted with cheese',
        caloriesKcal: 335, proteinGrams: 11, carbohydratesGrams: 34, fatGrams: 17, fiberGrams: 2, servingSizeGrams: 130,
        tasteTags: ['cheesy', 'crispy', 'savory'], foodTags: ['budget_friendly'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'bbb9', name: 'Brownie Sundae',
        description: 'Warm chocolate walnut brownie topped with vanilla ice cream & fudge',
        price: 140, category: 'Comfort Sides', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'high',
        ingredients: ['chocolate brownie', 'vanilla ice cream', 'chocolate fudge', 'walnuts', 'butter', 'sugar'],
        ingredientDescriptions: 'Recipe assumption: 170g dessert (80g brownie + 70g ice cream + 20g sauce)',
        caloriesKcal: 460, proteinGrams: 7, carbohydratesGrams: 58, fatGrams: 22, fiberGrams: 3, servingSizeGrams: 170,
        tasteTags: ['sweet', 'creamy'], foodTags: ['filling'], allergens: ['gluten', 'dairy', 'tree_nuts']
      })
    ]
  },

  {
    outletId: 'cv',
    name: 'The Coffee Vault',
    icon: '☕',
    cuisine: 'Specialty Coffee · Bakery · Café Bites',
    waitTime: '6–10 min',
    status: 'open',
    color: '#f3e8d6',
    dotColor: '#7c4a2d',
    upiId: 'thecoffeevault@ybl',
    upiName: 'The Coffee Vault',
    upiQrUrl: '/uploads/qr/cv.png',
    categories: ['Hot Coffee', 'Cold Coffee', 'Bakery & Bites'],
    menu: [
      item({
        itemCode: 'cv1', name: 'Espresso',
        description: 'Double-shot 100% Arabica espresso pulled fresh',
        price: 70, category: 'Hot Coffee', isVeg: true, dietaryType: 'vegan', spiceLevel: 'none', sweetnessLevel: 'none',
        ingredients: ['arabica espresso beans', 'water'],
        ingredientDescriptions: 'Recipe assumption: 60ml double espresso shot with no added milk or sugar',
        caloriesKcal: 10, proteinGrams: 1, carbohydratesGrams: 1, fatGrams: 0, fiberGrams: 0, servingSizeGrams: 60,
        tasteTags: ['savory'], foodTags: ['low_calorie', 'low_fat', 'budget_friendly'], allergens: []
      }),
      item({
        itemCode: 'cv2', name: 'Americano',
        description: 'Double espresso diluted with hot filtered water',
        price: 85, category: 'Hot Coffee', isVeg: true, dietaryType: 'vegan', spiceLevel: 'none', sweetnessLevel: 'none',
        ingredients: ['arabica espresso beans', 'hot water'],
        ingredientDescriptions: 'Recipe assumption: 240ml black Americano with zero sugar',
        caloriesKcal: 15, proteinGrams: 1, carbohydratesGrams: 2, fatGrams: 0, fiberGrams: 0, servingSizeGrams: 240,
        tasteTags: ['savory'], foodTags: ['low_calorie', 'low_fat', 'budget_friendly'], allergens: []
      }),
      item({
        itemCode: 'cv3', name: 'Cappuccino',
        description: 'Balanced espresso, steamed milk & velvety micro-foam',
        price: 110, category: 'Hot Coffee', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'low',
        ingredients: ['arabica espresso', 'toned milk', 'cocoa dust'],
        ingredientDescriptions: 'Recipe assumption: 240ml cup with ~180ml steamed toned milk, unsweetened',
        caloriesKcal: 115, proteinGrams: 6, carbohydratesGrams: 9, fatGrams: 6, fiberGrams: 0, servingSizeGrams: 240,
        tasteTags: ['creamy'], foodTags: ['low_calorie', 'healthy'], allergens: ['dairy']
      }),
      item({
        itemCode: 'cv4', name: 'Café Latte',
        description: 'Smooth double espresso folded into silky steamed milk',
        price: 120, category: 'Hot Coffee', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'low',
        ingredients: ['arabica espresso', 'toned milk'],
        ingredientDescriptions: 'Recipe assumption: 280ml latte with ~220ml steamed milk',
        caloriesKcal: 140, proteinGrams: 7, carbohydratesGrams: 11, fatGrams: 7, fiberGrams: 0, servingSizeGrams: 280,
        tasteTags: ['creamy'], foodTags: ['low_calorie'], allergens: ['dairy']
      }),
      item({
        itemCode: 'cv5', name: 'Mocha',
        description: 'Espresso blended with dark chocolate ganache & steamed milk',
        price: 135, category: 'Hot Coffee', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'medium',
        ingredients: ['arabica espresso', 'dark chocolate syrup', 'milk', 'cocoa powder'],
        ingredientDescriptions: 'Recipe assumption: 280ml cup with 20g chocolate syrup & 200ml milk',
        caloriesKcal: 230, proteinGrams: 7, carbohydratesGrams: 31, fatGrams: 8, fiberGrams: 2, servingSizeGrams: 280,
        tasteTags: ['sweet', 'creamy'], foodTags: ['low_calorie'], allergens: ['dairy']
      }),
      item({
        itemCode: 'cv6', name: 'Vault Cold Coffee',
        description: 'Signature chilled blended coffee topped with light cream',
        price: 125, category: 'Cold Coffee', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'medium',
        ingredients: ['espresso', 'chilled milk', 'sugar syrup', 'ice', 'cocoa'],
        ingredientDescriptions: 'Recipe assumption: 320ml cold coffee with 230ml milk & 18g sugar',
        caloriesKcal: 215, proteinGrams: 8, carbohydratesGrams: 30, fatGrams: 7, fiberGrams: 0, servingSizeGrams: 320,
        tasteTags: ['sweet', 'creamy'], foodTags: ['low_calorie'], allergens: ['dairy']
      }),
      item({
        itemCode: 'cv7', name: 'Iced Latte',
        description: 'Chilled milk poured over ice and double-shot espresso',
        price: 130, category: 'Cold Coffee', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'low',
        ingredients: ['arabica espresso', 'chilled milk', 'ice'],
        ingredientDescriptions: 'Recipe assumption: 300ml iced latte without added sugar syrup',
        caloriesKcal: 125, proteinGrams: 7, carbohydratesGrams: 10, fatGrams: 6, fiberGrams: 0, servingSizeGrams: 300,
        tasteTags: ['creamy'], foodTags: ['low_calorie', 'healthy'], allergens: ['dairy']
      }),
      item({
        itemCode: 'cv8', name: 'Hot Chocolate',
        description: 'Rich melted Belgian-style cocoa whisked into hot milk',
        price: 130, category: 'Hot Coffee', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'high',
        ingredients: ['dark cocoa', 'milk', 'sugar', 'chocolate chips'],
        ingredientDescriptions: 'Recipe assumption: 260ml hot chocolate with 25g dark chocolate & 210ml milk',
        caloriesKcal: 260, proteinGrams: 8, carbohydratesGrams: 32, fatGrams: 11, fiberGrams: 2, servingSizeGrams: 260,
        tasteTags: ['sweet', 'creamy'], foodTags: ['filling'], allergens: ['dairy']
      }),
      item({
        itemCode: 'cv9', name: 'Fudge Brownie',
        description: 'Dense dark-chocolate baked brownie square',
        price: 95, category: 'Bakery & Bites', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'high',
        ingredients: ['dark chocolate', 'butter', 'sugar', 'wheat flour', 'cocoa powder'],
        ingredientDescriptions: 'Recipe assumption: 85g eggless fudge brownie square',
        caloriesKcal: 360, proteinGrams: 5, carbohydratesGrams: 46, fatGrams: 18, fiberGrams: 3, servingSizeGrams: 85,
        tasteTags: ['sweet'], foodTags: ['budget_friendly'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'cv10', name: 'Chocolate Muffin',
        description: 'Soft double-chocolate chip bakery muffin',
        price: 85, category: 'Bakery & Bites', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'high',
        ingredients: ['wheat flour', 'cocoa powder', 'sugar', 'milk', 'vegetable oil', 'chocolate chips'],
        ingredientDescriptions: 'Recipe assumption: 95g bakery chocolate muffin',
        caloriesKcal: 340, proteinGrams: 5, carbohydratesGrams: 48, fatGrams: 15, fiberGrams: 2, servingSizeGrams: 95,
        tasteTags: ['sweet', 'creamy'], foodTags: ['budget_friendly'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'cv11', name: 'Grilled Café Sandwich',
        description: 'Pesto-veggie & mozzarella grilled sourdough sandwich',
        price: 135, category: 'Bakery & Bites', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['sourdough bread', 'mozzarella cheese', 'basil pesto', 'tomato', 'spinach', 'olive oil'],
        ingredientDescriptions: 'Recipe assumption: 195g café sandwich with 35g mozzarella & pesto',
        caloriesKcal: 380, proteinGrams: 14, carbohydratesGrams: 38, fatGrams: 19, fiberGrams: 3, servingSizeGrams: 195,
        tasteTags: ['cheesy', 'crispy', 'savory'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy', 'tree_nuts']
      }),
      item({
        itemCode: 'cv12', name: 'Butter Croissant',
        description: 'Flaky French-style laminated pastry baked golden',
        price: 95, category: 'Bakery & Bites', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'low',
        ingredients: ['wheat flour', 'butter', 'milk', 'yeast', 'sugar', 'salt'],
        ingredientDescriptions: 'Recipe assumption: 70g baked butter croissant',
        caloriesKcal: 280, proteinGrams: 6, carbohydratesGrams: 30, fatGrams: 15, fiberGrams: 2, servingSizeGrams: 70,
        tasteTags: ['crispy', 'savory'], foodTags: ['low_calorie', 'budget_friendly'], allergens: ['gluten', 'dairy']
      })
    ]
  },

  {
    outletId: 'bb',
    name: 'Burritto Bros',
    icon: '🌯',
    cuisine: 'Mexican Fast Food · Burritos · Tacos',
    waitTime: '12–16 min',
    status: 'open',
    color: '#dcfce7',
    dotColor: '#15803d',
    upiId: 'burrittobros@ybl',
    upiName: 'Burritto Bros',
    upiQrUrl: '/uploads/qr/bb.png',
    categories: ['Burritos', 'Bowls & Tacos', 'Sides & Dips'],
    menu: [
      item({
        itemCode: 'bb1', name: 'Classic Veg Burrito',
        description: 'Warm flour tortilla loaded with cilantro rice, rajma beans, corn & salsa',
        price: 135, category: 'Burritos', isVeg: true, dietaryType: 'vegan', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['flour tortilla', 'rice', 'kidney beans', 'sweet corn', 'tomato salsa', 'lettuce', 'spices'],
        ingredientDescriptions: 'Recipe assumption: 290g burrito with 1 tortilla, 100g rice & 75g beans',
        caloriesKcal: 430, proteinGrams: 13, carbohydratesGrams: 72, fatGrams: 9, fiberGrams: 9, servingSizeGrams: 290,
        tasteTags: ['savory', 'tangy', 'spicy'], foodTags: ['healthy', 'high_fiber', 'filling', 'low_fat'], allergens: ['gluten']
      }),
      item({
        itemCode: 'bb2', name: 'Paneer Burrito',
        description: 'Chipotle-spiced paneer, Mexican rice, black beans, salsa & cheddar',
        price: 160, category: 'Burritos', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['flour tortilla', 'paneer', 'rice', 'black beans', 'cheddar cheese', 'salsa', 'chipotle sauce'],
        ingredientDescriptions: 'Recipe assumption: 310g burrito with 80g grilled paneer & cheese',
        caloriesKcal: 540, proteinGrams: 23, carbohydratesGrams: 62, fatGrams: 22, fiberGrams: 7, servingSizeGrams: 310,
        tasteTags: ['savory', 'cheesy', 'spicy'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'bb3', name: 'Chicken Burrito',
        description: 'Fajita-grilled chicken, cilantro rice, beans, salsa & sour cream',
        price: 175, category: 'Burritos', isVeg: false, dietaryType: 'non_vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['flour tortilla', 'chicken breast', 'rice', 'kidney beans', 'salsa', 'sour cream', 'spices'],
        ingredientDescriptions: 'Recipe assumption: 320g burrito with 115g grilled chicken & 70g beans',
        caloriesKcal: 520, proteinGrams: 34, carbohydratesGrams: 60, fatGrams: 15, fiberGrams: 7, servingSizeGrams: 320,
        tasteTags: ['savory', 'spicy', 'tangy'], foodTags: ['high_protein', 'filling', 'healthy'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'bb4', name: 'Mexican Rice Bowl',
        description: 'Naked burrito bowl with herb rice, spiced beans, fajita veggies & guacamole',
        price: 165, category: 'Bowls & Tacos', isVeg: true, dietaryType: 'vegan', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['rice', 'kidney beans', 'bell pepper', 'sweet corn', 'avocado guacamole', 'tomato salsa'],
        ingredientDescriptions: 'Recipe assumption: 340g bowl with 150g rice, 85g beans & 35g guacamole',
        caloriesKcal: 450, proteinGrams: 14, carbohydratesGrams: 68, fatGrams: 13, fiberGrams: 11, servingSizeGrams: 340,
        tasteTags: ['tangy', 'savory'], foodTags: ['healthy', 'high_fiber', 'filling'], allergens: []
      }),
      item({
        itemCode: 'bb5', name: 'Bean and Cheese Burrito',
        description: 'Slow-simmered spiced kidney beans & melted cheddar-jack in warm tortilla',
        price: 120, category: 'Burritos', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['flour tortilla', 'kidney beans', 'cheddar cheese', 'onion', 'cumin', 'garlic'],
        ingredientDescriptions: 'Recipe assumption: 240g burrito with 110g mashed beans & 40g cheese',
        caloriesKcal: 420, proteinGrams: 18, carbohydratesGrams: 54, fatGrams: 15, fiberGrams: 8, servingSizeGrams: 240,
        tasteTags: ['cheesy', 'savory', 'creamy'], foodTags: ['high_protein', 'high_fiber', 'budget_friendly'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'bb6', name: 'Loaded Nachos',
        description: 'Corn tortilla chips piled with queso, refried beans, jalapeños & salsa',
        price: 145, category: 'Sides & Dips', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['corn tortilla chips', 'cheese sauce', 'kidney beans', 'jalapenos', 'tomato salsa', 'sour cream'],
        ingredientDescriptions: 'Recipe assumption: 220g shareable nachos tray',
        caloriesKcal: 510, proteinGrams: 12, carbohydratesGrams: 56, fatGrams: 27, fiberGrams: 6, servingSizeGrams: 220,
        tasteTags: ['crispy', 'cheesy', 'tangy'], foodTags: ['filling'], allergens: ['dairy']
      }),
      item({
        itemCode: 'bb7', name: 'Quesadilla',
        description: 'Griddled flour tortilla stuffed with melted cheese, corn & bell peppers',
        price: 130, category: 'Bowls & Tacos', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['flour tortilla', 'cheddar cheese', 'mozzarella', 'sweet corn', 'bell pepper', 'butter'],
        ingredientDescriptions: 'Recipe assumption: 200g toasted quesadilla cut into 4 wedges',
        caloriesKcal: 440, proteinGrams: 17, carbohydratesGrams: 40, fatGrams: 24, fiberGrams: 3, servingSizeGrams: 200,
        tasteTags: ['cheesy', 'crispy', 'savory'], foodTags: ['high_protein', 'filling'], allergens: ['gluten', 'dairy']
      }),
      item({
        itemCode: 'bb8', name: 'Tacos (2 pcs)',
        description: 'Two crisp corn taco shells filled with spiced beans, lettuce, salsa & cheese',
        price: 115, category: 'Bowls & Tacos', isVeg: true, dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['corn taco shells', 'kidney beans', 'lettuce', 'cheddar cheese', 'tomato salsa', 'corn'],
        ingredientDescriptions: 'Recipe assumption: 2 tacos (~180g total)',
        caloriesKcal: 320, proteinGrams: 11, carbohydratesGrams: 40, fatGrams: 13, fiberGrams: 6, servingSizeGrams: 180,
        tasteTags: ['crispy', 'tangy', 'savory'], foodTags: ['low_calorie', 'healthy', 'budget_friendly'], allergens: ['dairy']
      }),
      item({
        itemCode: 'bb9', name: 'Fresh Tomato Salsa',
        description: 'Zesty pico de gallo with diced tomatoes, onions, lime & cilantro',
        price: 45, category: 'Sides & Dips', isVeg: true, dietaryType: 'vegan', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['tomato', 'onion', 'cilantro', 'lime juice', 'jalapeno', 'salt'],
        ingredientDescriptions: 'Recipe assumption: 100g fresh salsa cup',
        caloriesKcal: 35, proteinGrams: 1, carbohydratesGrams: 7, fatGrams: 0, fiberGrams: 2, servingSizeGrams: 100,
        tasteTags: ['tangy', 'spicy'], foodTags: ['low_calorie', 'low_fat', 'healthy', 'budget_friendly'], allergens: []
      }),
      item({
        itemCode: 'bb10', name: 'Guacamole',
        description: 'Creamy mashed avocado with lime, onion, tomato & coriander',
        price: 85, category: 'Sides & Dips', isVeg: true, dietaryType: 'vegan', spiceLevel: 'none', sweetnessLevel: 'none',
        ingredients: ['avocado', 'lime juice', 'onion', 'tomato', 'cilantro', 'salt'],
        ingredientDescriptions: 'Recipe assumption: 100g fresh guacamole dip',
        caloriesKcal: 160, proteinGrams: 2, carbohydratesGrams: 9, fatGrams: 14, fiberGrams: 7, servingSizeGrams: 100,
        tasteTags: ['creamy', 'tangy'], foodTags: ['healthy', 'low_calorie', 'high_fiber'], allergens: []
      })
    ]
  },

  {
    outletId: 'ep',
    name: 'EggsPert',
    icon: '🍳',
    cuisine: 'Egg Specialist · High-Protein Breakfast',
    waitTime: '8–12 min',
    status: 'open',
    color: '#fef9c3',
    dotColor: '#ca8a04',
    upiId: 'eggspert@ybl',
    upiName: 'EggsPert',
    upiQrUrl: '/uploads/qr/ep.png',
    categories: ['Omelettes & Plates', 'Rolls & Sandwiches', 'Rice & Toast'],
    menu: [
      item({
        itemCode: 'ep1', name: 'Classic Omelette',
        description: 'Fluffy 3-egg omelette seasoned with sea salt, cracked pepper & herbs',
        price: 75, category: 'Omelettes & Plates', isVeg: false, dietaryType: 'egg', spiceLevel: 'none', sweetnessLevel: 'none',
        ingredients: ['eggs', 'butter', 'black pepper', 'salt', 'coriander'],
        ingredientDescriptions: 'Recipe assumption: 3 whole eggs (~150g) cooked in 8g butter',
        caloriesKcal: 270, proteinGrams: 19, carbohydratesGrams: 2, fatGrams: 21, fiberGrams: 0, servingSizeGrams: 160,
        tasteTags: ['savory'], foodTags: ['high_protein', 'low_calorie', 'budget_friendly'], allergens: ['eggs', 'dairy']
      }),
      item({
        itemCode: 'ep2', name: 'Cheese Omelette',
        description: '3-egg omelette folded with melted cheddar & mozzarella',
        price: 95, category: 'Omelettes & Plates', isVeg: false, dietaryType: 'egg', spiceLevel: 'none', sweetnessLevel: 'none',
        ingredients: ['eggs', 'cheddar cheese', 'mozzarella', 'butter', 'black pepper'],
        ingredientDescriptions: 'Recipe assumption: 3 whole eggs with 30g shredded cheese & 8g butter',
        caloriesKcal: 380, proteinGrams: 26, carbohydratesGrams: 3, fatGrams: 29, fiberGrams: 0, servingSizeGrams: 190,
        tasteTags: ['cheesy', 'savory', 'creamy'], foodTags: ['high_protein', 'budget_friendly'], allergens: ['eggs', 'dairy']
      }),
      item({
        itemCode: 'ep3', name: 'Masala Omelette',
        description: 'Desi 3-egg omelette with finely chopped onion, tomato, green chilli & coriander',
        price: 85, category: 'Omelettes & Plates', isVeg: false, dietaryType: 'egg', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['eggs', 'onion', 'tomato', 'green chilli', 'coriander', 'oil', 'turmeric'],
        ingredientDescriptions: 'Recipe assumption: 3 whole eggs (~180g total) with fresh onion-tomato masala',
        caloriesKcal: 290, proteinGrams: 19, carbohydratesGrams: 6, fatGrams: 21, fiberGrams: 1, servingSizeGrams: 180,
        tasteTags: ['spicy', 'savory'], foodTags: ['high_protein', 'low_calorie', 'budget_friendly'], allergens: ['eggs']
      }),
      item({
        itemCode: 'ep4', name: 'Egg Bhurji',
        description: 'Spiced scrambled 4 eggs sautéed with onion, tomato, ginger & pav/toast',
        price: 105, category: 'Omelettes & Plates', isVeg: false, dietaryType: 'egg', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['eggs', 'onion', 'tomato', 'green chilli', 'ginger', 'butter', 'garam masala'],
        ingredientDescriptions: 'Recipe assumption: 4 scrambled eggs (~220g) cooked with aromatics and 10g butter',
        caloriesKcal: 370, proteinGrams: 25, carbohydratesGrams: 9, fatGrams: 26, fiberGrams: 2, servingSizeGrams: 220,
        tasteTags: ['spicy', 'savory'], foodTags: ['high_protein', 'filling'], allergens: ['eggs', 'dairy']
      }),
      item({
        itemCode: 'ep5', name: 'Egg Roll',
        description: 'Flaky paratha layered with 2 spiced eggs, crunchy onions & mint chutney',
        price: 90, category: 'Rolls & Sandwiches', isVeg: false, dietaryType: 'egg', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['wheat paratha', 'eggs', 'onion', 'green chilli', 'mint chutney', 'chaat masala', 'oil'],
        ingredientDescriptions: 'Recipe assumption: 210g street-style double-egg paratha roll',
        caloriesKcal: 420, proteinGrams: 17, carbohydratesGrams: 40, fatGrams: 21, fiberGrams: 3, servingSizeGrams: 210,
        tasteTags: ['savory', 'spicy', 'tangy'], foodTags: ['high_protein', 'filling', 'budget_friendly'], allergens: ['eggs', 'gluten']
      }),
      item({
        itemCode: 'ep6', name: 'Egg Sandwich',
        description: 'Grilled sandwich with creamy herb egg-salad & crisp lettuce',
        price: 95, category: 'Rolls & Sandwiches', isVeg: false, dietaryType: 'egg', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['bread', 'boiled eggs', 'mayonnaise', 'mustard', 'lettuce', 'black pepper'],
        ingredientDescriptions: 'Recipe assumption: 200g sandwich with 2 chopped boiled eggs & 15g light mayo',
        caloriesKcal: 360, proteinGrams: 18, carbohydratesGrams: 34, fatGrams: 17, fiberGrams: 2, servingSizeGrams: 200,
        tasteTags: ['creamy', 'savory'], foodTags: ['high_protein', 'healthy', 'budget_friendly'], allergens: ['eggs', 'gluten', 'dairy']
      }),
      item({
        itemCode: 'ep7', name: 'Boiled Egg Plate (4 pcs)',
        description: '4 hard-boiled eggs sliced and dusted with chaat masala & black pepper',
        price: 70, category: 'Omelettes & Plates', isVeg: false, dietaryType: 'egg', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['eggs', 'chaat masala', 'black pepper', 'black salt'],
        ingredientDescriptions: 'Recipe assumption: 4 whole large boiled eggs (~200g), zero added oil',
        caloriesKcal: 280, proteinGrams: 25, carbohydratesGrams: 2, fatGrams: 19, fiberGrams: 0, servingSizeGrams: 200,
        tasteTags: ['savory'], foodTags: ['high_protein', 'low_calorie', 'healthy', 'budget_friendly'], allergens: ['eggs']
      }),
      item({
        itemCode: 'ep8', name: 'Egg Fried Rice',
        description: 'Wok-tossed basmati rice with 3 scrambled eggs, spring onions & soy',
        price: 120, category: 'Rice & Toast', isVeg: false, dietaryType: 'egg', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['rice', 'eggs', 'spring onion', 'carrot', 'soy sauce', 'garlic', 'oil'],
        ingredientDescriptions: 'Recipe assumption: 310g wok-fried rice with 3 whole eggs',
        caloriesKcal: 460, proteinGrams: 22, carbohydratesGrams: 56, fatGrams: 16, fiberGrams: 3, servingSizeGrams: 310,
        tasteTags: ['savory'], foodTags: ['high_protein', 'filling'], allergens: ['eggs', 'soy']
      }),
      item({
        itemCode: 'ep9', name: 'Egg Wrap',
        description: 'Warm whole-wheat wrap with 3-egg scramble, veggies & chipotle sauce',
        price: 115, category: 'Rolls & Sandwiches', isVeg: false, dietaryType: 'egg', spiceLevel: 'medium', sweetnessLevel: 'none',
        ingredients: ['whole wheat tortilla', 'eggs', 'bell pepper', 'onion', 'chipotle sauce', 'cheese'],
        ingredientDescriptions: 'Recipe assumption: 220g wrap with 3 scrambled eggs & 15g cheese',
        caloriesKcal: 410, proteinGrams: 23, carbohydratesGrams: 34, fatGrams: 20, fiberGrams: 3, servingSizeGrams: 220,
        tasteTags: ['savory', 'spicy', 'cheesy'], foodTags: ['high_protein', 'filling'], allergens: ['eggs', 'gluten', 'dairy']
      }),
      item({
        itemCode: 'ep10', name: 'Egg Cheese Toast',
        description: '2 slices toasted bread topped with fried eggs, melted cheddar & herbs',
        price: 100, category: 'Rice & Toast', isVeg: false, dietaryType: 'egg', spiceLevel: 'mild', sweetnessLevel: 'none',
        ingredients: ['bread', 'eggs', 'cheddar cheese', 'butter', 'oregano', 'chilli flakes'],
        ingredientDescriptions: 'Recipe assumption: 190g open-faced egg cheese toast (2 slices + 2 eggs + 25g cheese)',
        caloriesKcal: 390, proteinGrams: 21, carbohydratesGrams: 32, fatGrams: 20, fiberGrams: 2, servingSizeGrams: 190,
        tasteTags: ['cheesy', 'crispy', 'savory'], foodTags: ['high_protein', 'budget_friendly'], allergens: ['eggs', 'gluten', 'dairy']
      })
    ]
  }
];

const NEW_STAFF_DATA = [
  { name: 'Momo Box Staff',    email: 'staff.mb@bennett.edu.in',  password: 'staff123', outletId: 'mb',  staffId: 'MB-STAFF-001' },
  { name: 'B2B Staff',         email: 'staff.b2b@bennett.edu.in', password: 'staff123', outletId: 'b2b', staffId: 'B2B-STAFF-001' },
  { name: 'Big Bear Staff',    email: 'staff.bbb@bennett.edu.in', password: 'staff123', outletId: 'bbb', staffId: 'BBB-STAFF-001' },
  { name: 'Coffee Vault Staff',email: 'staff.cv@bennett.edu.in',  password: 'staff123', outletId: 'cv',  staffId: 'CV-STAFF-001' },
  { name: 'Burritto Bros Staff',email:'staff.bb@bennett.edu.in',  password: 'staff123', outletId: 'bb',  staffId: 'BB-STAFF-001' },
  { name: 'Eggs Pert Staff',   email: 'staff.ep@bennett.edu.in',  password: 'staff123', outletId: 'ep',  staffId: 'EP-STAFF-001' }
];

module.exports = { NEW_OUTLETS_DATA, NEW_STAFF_DATA };
