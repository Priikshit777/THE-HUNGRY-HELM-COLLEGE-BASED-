/**
 * SEED SCRIPT
 * Run once to populate MongoDB with the 5 outlets + menus from script.js
 * and create demo staff accounts (one per outlet).
 *
 * Usage:
 *   cp .env.example .env        # fill in your MONGO_URI
 *   npm run seed
 */
require('dotenv').config();
const mongoose  = require('mongoose');
const connectDB = require('./db');
const Outlet    = require('../models/Outlet');
const User      = require('../models/User');
const { NEW_OUTLETS_DATA, NEW_STAFF_DATA } = require('./newOutletsSeed');

// ─── Outlet + menu data (mirrors OUTLETS array in script.js exactly) ───────
const OUTLETS_DATA = [
  {
    outletId: 'ik', name: 'Infinity Kitchens', icon: '🍛',
    cuisine: 'North Indian · Thalis · Curries', waitTime: '15–20 min',
    status: 'open', color: '#e8f5e8', dotColor: '#2d7a2d',
    // ── Replace these with real values from the outlet owner ──
    upiId:    'infinitykitchens@ybl',
    upiName:  'Infinity Kitchens',
    upiQrUrl: '/uploads/qr/ik.png',   // place actual QR image at uploads/qr/ik.png
    categories: ['Mains','Rice','Breads','Drinks'],
    menu: [
      {
        itemCode:'ik1', name:'Butter Chicken',
        description:'Tomato cream gravy, tender chicken',
        price:150, category:'Mains',  isVeg:false, inStock:true,
        preparationTime: 20,
        ingredients: ['chicken', 'tomato', 'cream', 'butter', 'onion', 'garlic', 'ginger', 'spices'],
        ingredientDescriptions: 'Tender chicken pieces simmered in rich tomato-cream gravy with aromatic spices',
        caloriesKcal: 480, proteinGrams: 28, carbohydratesGrams: 15, fatGrams: 35, servingSizeGrams: 250,
        fiberGrams: 3, sugarGrams: 8, sodiumMg: 850,
        dietaryType: 'non_vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'creamy', 'spicy'], foodTags: ['filling', 'high_protein'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik2', name:'Dal Makhani',
        description:'Overnight slow-cooked black lentils',
        price:110, category:'Mains',  isVeg:true,  inStock:true,
        preparationTime: 25,
        ingredients: ['black lentils', 'kidney beans', 'cream', 'butter', 'tomato', 'onion', 'garlic', 'ginger', 'spices'],
        ingredientDescriptions: 'Slow-cooked black lentils and kidney beans in rich tomato-cream gravy',
        caloriesKcal: 320, proteinGrams: 14, carbohydratesGrams: 35, fatGrams: 14, servingSizeGrams: 250,
        fiberGrams: 12, sugarGrams: 6, sodiumMg: 580,
        dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'creamy'], foodTags: ['high_protein', 'healthy', 'filling'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik3', name:'Paneer Butter Masala',
        description:'Cottage cheese in aromatic tomato gravy',
        price:130, category:'Mains',  isVeg:true,  inStock:true,
        preparationTime: 18,
        ingredients: ['paneer', 'tomato', 'cream', 'butter', 'onion', 'cashew', 'spices'],
        ingredientDescriptions: 'Fresh cottage cheese cubes in rich cashew-tomato cream gravy',
        caloriesKcal: 420, proteinGrams: 18, carbohydratesGrams: 18, fatGrams: 32, servingSizeGrams: 250,
        fiberGrams: 3, sugarGrams: 8, sodiumMg: 720,
        dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'creamy', 'cheesy'], foodTags: ['high_protein', 'filling'],
        allergens: ['dairy', 'tree_nuts'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik4', name:'Shahi Paneer',
        description:'Rich cashew-cream gravy, saffron',
        price:140, category:'Mains',  isVeg:true,  inStock:false,
        preparationTime: 20,
        ingredients: ['paneer', 'cashew', 'cream', 'tomato', 'onion', 'saffron', 'spices'],
        ingredientDescriptions: 'Premium paneer in luxurious cashew-saffron cream gravy',
        caloriesKcal: 450, proteinGrams: 16, carbohydratesGrams: 20, fatGrams: 35, servingSizeGrams: 250,
        fiberGrams: 2, sugarGrams: 7, sodiumMg: 680,
        dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'creamy', 'cheesy'], foodTags: ['filling'],
        allergens: ['dairy', 'tree_nuts'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik5', name:'Chicken Biryani',
        description:'Dum-cooked basmati, whole spices',
        price:175, category:'Rice',   isVeg:false, inStock:true,
        preparationTime: 30,
        ingredients: ['chicken', 'basmati rice', 'yogurt', 'onion', 'mint', 'cilantro', 'spices', 'ghee'],
        ingredientDescriptions: 'Aromatic basmati rice layered with marinated chicken, slow-cooked dum style',
        caloriesKcal: 580, proteinGrams: 32, carbohydratesGrams: 68, fatGrams: 18, servingSizeGrams: 350,
        fiberGrams: 3, sugarGrams: 5, sodiumMg: 820,
        dietaryType: 'non_vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        tasteTags: ['savory', 'spicy', 'aromatic'], foodTags: ['filling', 'high_protein'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik6', name:'Veg Biryani',
        description:'Garden vegetables, aromatic dum rice',
        price:130, category:'Rice',   isVeg:true,  inStock:true,
        preparationTime: 25,
        ingredients: ['basmati rice', 'mixed vegetables', 'yogurt', 'onion', 'mint', 'cilantro', 'spices', 'ghee'],
        ingredientDescriptions: 'Fragrant basmati rice with seasonal vegetables, slow-cooked with aromatic spices',
        caloriesKcal: 420, proteinGrams: 10, carbohydratesGrams: 72, fatGrams: 12, servingSizeGrams: 350,
        fiberGrams: 6, sugarGrams: 6, sodiumMg: 580,
        dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        tasteTags: ['savory', 'aromatic', 'spicy'], foodTags: ['filling', 'healthy'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik7', name:'Jeera Rice',
        description:'Cumin-tempered basmati',
        price:60,  category:'Rice',   isVeg:true,  inStock:true,
        preparationTime: 10,
        ingredients: ['basmati rice', 'cumin seeds', 'ghee', 'bay leaf', 'cloves'],
        ingredientDescriptions: 'Aromatic basmati rice tempered with cumin and whole spices',
        caloriesKcal: 280, proteinGrams: 5, carbohydratesGrams: 55, fatGrams: 5, servingSizeGrams: 200,
        fiberGrams: 1, sugarGrams: 0, sodiumMg: 320,
        dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'none',
        tasteTags: ['savory', 'aromatic'], foodTags: ['budget_friendly'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik8', name:'Butter Naan',
        description:'Tandoor-baked, fresh butter',
        price:15,  category:'Breads', isVeg:true,  inStock:true,
        preparationTime: 8,
        ingredients: ['wheat flour', 'yeast', 'yogurt', 'butter', 'milk'],
        ingredientDescriptions: 'Soft leavened flatbread baked in tandoor, brushed with butter',
        caloriesKcal: 180, proteinGrams: 5, carbohydratesGrams: 28, fatGrams: 6, servingSizeGrams: 80,
        fiberGrams: 1, sugarGrams: 2, sodiumMg: 280,
        dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'none',
        tasteTags: ['savory', 'cheesy'], foodTags: ['budget_friendly'],
        allergens: ['gluten', 'dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik9', name:'Laccha Paratha',
        description:'Layered whole-wheat, ghee-finished',
        price:20,  category:'Breads', isVeg:true,  inStock:true,
        preparationTime: 12,
        ingredients: ['whole wheat flour', 'ghee', 'salt', 'water'],
        ingredientDescriptions: 'Multi-layered whole wheat flatbread cooked with ghee',
        caloriesKcal: 220, proteinGrams: 5, carbohydratesGrams: 30, fatGrams: 9, servingSizeGrams: 85,
        fiberGrams: 3, sugarGrams: 1, sodiumMg: 200,
        dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'none',
        tasteTags: ['savory', 'crispy'], foodTags: ['budget_friendly', 'healthy'],
        allergens: ['gluten', 'dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ik10', name:'Masala Chai',
        description:'Ginger, cardamom, strong brew',
        price:20,  category:'Drinks', isVeg:true,  inStock:true,
        preparationTime: 5,
        ingredients: ['tea leaves', 'milk', 'ginger', 'cardamom', 'sugar', 'spices'],
        ingredientDescriptions: 'Strong black tea brewed with aromatic spices and milk',
        caloriesKcal: 80, proteinGrams: 3, carbohydratesGrams: 10, fatGrams: 3, servingSizeGrams: 150,
        fiberGrams: 0, sugarGrams: 8, sodiumMg: 50,
        dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'medium',
        tasteTags: ['spicy', 'sweet', 'aromatic'], foodTags: ['budget_friendly'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
    ]
  },
  {
    outletId: 'hc', name: 'House of Chow', icon: '🍜',
    cuisine: 'Chinese · Noodles · Fried Rice', waitTime: '10–15 min',
    status: 'open', color: '#fef5e7', dotColor: '#b8860b',
    upiId:    'houseofchow@ybl',
    upiName:  'House of Chow',
    upiQrUrl: '/uploads/qr/hc.png',
    categories: ['Noodles','Rice','Soups','Sides'],
    menu: [
      {
        itemCode:'hc1', name:'Veg Hakka Noodles',
        description:'Stir-fried, chilli-soy toss',
        price:90,  category:'Noodles', isVeg:true,  inStock:true,
        preparationTime: 12,
        ingredients: ['hakka noodles', 'cabbage', 'carrot', 'bell pepper', 'spring onion', 'soy sauce', 'chilli sauce', 'vinegar', 'oil'],
        ingredientDescriptions: 'Stir-fried noodles with crisp vegetables in tangy chilli-soy sauce',
        caloriesKcal: 380, proteinGrams: 10, carbohydratesGrams: 58, fatGrams: 12, servingSizeGrams: 300,
        fiberGrams: 4, sugarGrams: 6, sodiumMg: 980,
        dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'low',
        tasteTags: ['savory', 'spicy', 'tangy'], foodTags: ['filling', 'budget_friendly'],
        allergens: ['gluten', 'soy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hc2', name:'Chicken Chow Mein',
        description:'Wok-tossed, scallions, dark soy',
        price:120, category:'Noodles', isVeg:false, inStock:true,
        preparationTime: 15,
        ingredients: ['egg noodles', 'chicken', 'cabbage', 'carrot', 'spring onion', 'dark soy sauce', 'oyster sauce', 'garlic', 'ginger', 'oil'],
        ingredientDescriptions: 'Wok-tossed egg noodles with chicken and vegetables in dark soy glaze',
        caloriesKcal: 450, proteinGrams: 26, carbohydratesGrams: 52, fatGrams: 16, servingSizeGrams: 320,
        fiberGrams: 3, sugarGrams: 8, sodiumMg: 1100,
        dietaryType: 'non_vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'umami'], foodTags: ['high_protein', 'filling'],
        allergens: ['gluten', 'soy', 'eggs'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hc3', name:'Schezwan Noodles',
        description:'Fiery Schezwan sauce, loaded veggies',
        price:100, category:'Noodles', isVeg:true,  inStock:true,
        preparationTime: 12,
        ingredients: ['hakka noodles', 'schezwan sauce', 'cabbage', 'carrot', 'bell pepper', 'spring onion', 'garlic', 'ginger', 'oil'],
        ingredientDescriptions: 'Spicy stir-fried noodles with vegetables in fiery Schezwan chilli-garlic sauce',
        caloriesKcal: 400, proteinGrams: 11, carbohydratesGrams: 60, fatGrams: 14, servingSizeGrams: 300,
        fiberGrams: 5, sugarGrams: 8, sodiumMg: 1200,
        dietaryType: 'vegetarian', spiceLevel: 'hot', sweetnessLevel: 'low',
        tasteTags: ['spicy', 'savory', 'tangy'], foodTags: ['filling', 'budget_friendly'],
        allergens: ['gluten', 'soy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hc4', name:'Fried Rice',
        description:'Egg fried, seasonal vegetables',
        price:95,  category:'Rice',    isVeg:false, inStock:true,
        preparationTime: 12,
        ingredients: ['rice', 'egg', 'carrot', 'peas', 'spring onion', 'soy sauce', 'oil'],
        ingredientDescriptions: 'Wok-fried rice with egg and seasonal vegetables',
        caloriesKcal: 380, proteinGrams: 12, carbohydratesGrams: 55, fatGrams: 12, servingSizeGrams: 300,
        fiberGrams: 3, sugarGrams: 4, sodiumMg: 850,
        dietaryType: 'egg', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'umami'], foodTags: ['filling', 'budget_friendly'],
        allergens: ['eggs', 'soy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hc5', name:'Chicken Fried Rice',
        description:'Wok-tossed chicken, scallions',
        price:120, category:'Rice',    isVeg:false, inStock:true,
        preparationTime: 15,
        ingredients: ['rice', 'chicken', 'egg', 'carrot', 'spring onion', 'soy sauce', 'oyster sauce', 'oil'],
        ingredientDescriptions: 'Wok-tossed rice with chicken, egg, and scallions',
        caloriesKcal: 460, proteinGrams: 28, carbohydratesGrams: 52, fatGrams: 14, servingSizeGrams: 320,
        fiberGrams: 3, sugarGrams: 5, sodiumMg: 980,
        dietaryType: 'non_vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'umami'], foodTags: ['high_protein', 'filling'],
        allergens: ['eggs', 'soy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hc6', name:'Manchow Soup',
        description:'Thick spiced broth, crispy noodles',
        price:60,  category:'Soups',   isVeg:true,  inStock:true,
        preparationTime: 10,
        ingredients: ['vegetable stock', 'cabbage', 'carrot', 'mushroom', 'spring onion', 'soy sauce', 'chilli sauce', 'cornflour', 'fried noodles'],
        ingredientDescriptions: 'Thick spiced vegetable broth topped with crispy fried noodles',
        caloriesKcal: 180, proteinGrams: 5, carbohydratesGrams: 25, fatGrams: 7, servingSizeGrams: 250,
        fiberGrams: 3, sugarGrams: 4, sodiumMg: 720,
        dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'low',
        tasteTags: ['savory', 'spicy', 'umami'], foodTags: ['low_calorie', 'healthy'],
        allergens: ['gluten', 'soy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hc7', name:'Spring Rolls (3)',
        description:'Crispy, spiced vegetable filling',
        price:70,  category:'Sides',   isVeg:true,  inStock:true,
        preparationTime: 10,
        ingredients: ['spring roll wrapper', 'cabbage', 'carrot', 'spring onion', 'soy sauce', 'pepper', 'oil'],
        ingredientDescriptions: 'Crispy fried rolls with spiced vegetable filling, served with chilli dip',
        caloriesKcal: 280, proteinGrams: 6, carbohydratesGrams: 32, fatGrams: 14, servingSizeGrams: 150,
        fiberGrams: 3, sugarGrams: 3, sodiumMg: 580,
        dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['crispy', 'savory'], foodTags: ['budget_friendly'],
        allergens: ['gluten', 'soy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hc8', name:'Veg Momos (6)',
        description:'Steamed dumplings, chilli dip',
        price:80,  category:'Sides',   isVeg:true,  inStock:true,
        preparationTime: 15,
        ingredients: ['wheat flour', 'cabbage', 'carrot', 'spring onion', 'ginger', 'garlic', 'soy sauce', 'pepper'],
        ingredientDescriptions: 'Steamed wheat dumplings with vegetable filling, served with spicy chilli dip',
        caloriesKcal: 260, proteinGrams: 8, carbohydratesGrams: 42, fatGrams: 7, servingSizeGrams: 180,
        fiberGrams: 3, sugarGrams: 3, sodiumMg: 480,
        dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'low',
        tasteTags: ['savory', 'spicy'], foodTags: ['healthy', 'budget_friendly', 'high_protein'],
        allergens: ['gluten', 'soy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
    ]
  },
  {
    outletId: 'ss', name: 'Southern Stories', icon: '🌶️',
    cuisine: 'South Indian · Dosas · Idli', waitTime: '20–25 min',
    status: 'busy', color: '#fce8e8', dotColor: '#c05030',
    upiId:    'southernstories@ybl',
    upiName:  'Southern Stories',
    upiQrUrl: '/uploads/qr/ss.png',
    categories: ['Dosas','Tiffin','Rice','Drinks'],
    menu: [
      {
        itemCode:'ss1', name:'Masala Dosa',
        description:'Crisp rice crepe, spiced potato',
        price:70,  category:'Dosas',  isVeg:true, inStock:true,
        preparationTime: 18,
        ingredients: ['rice', 'urad dal', 'potato', 'onion', 'mustard seeds', 'curry leaves', 'turmeric', 'green chilli', 'oil', 'coconut chutney', 'sambar'],
        ingredientDescriptions: 'Crispy fermented rice-lentil crepe stuffed with spiced potato filling, served with sambar and coconut chutney',
        caloriesKcal: 320, proteinGrams: 8, carbohydratesGrams: 48, fatGrams: 12, servingSizeGrams: 250,
        fiberGrams: 4, sugarGrams: 3, sodiumMg: 580,
        dietaryType: 'vegan', spiceLevel: 'medium', sweetnessLevel: 'none',
        tasteTags: ['crispy', 'savory', 'spicy', 'tangy'], foodTags: ['healthy', 'filling', 'budget_friendly'],
        allergens: [],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ss2', name:'Onion Rava Dosa',
        description:'Lacy thin crepe, caramelised onions',
        price:80,  category:'Dosas',  isVeg:true, inStock:true,
        preparationTime: 15,
        ingredients: ['semolina', 'rice flour', 'onion', 'green chilli', 'cumin', 'curry leaves', 'oil', 'coconut chutney', 'sambar'],
        ingredientDescriptions: 'Thin crispy semolina crepe with caramelised onions, served with sambar and chutney',
        caloriesKcal: 280, proteinGrams: 6, carbohydratesGrams: 42, fatGrams: 10, servingSizeGrams: 220,
        fiberGrams: 2, sugarGrams: 4, sodiumMg: 480,
        dietaryType: 'vegan', spiceLevel: 'medium', sweetnessLevel: 'low',
        tasteTags: ['crispy', 'savory', 'sweet', 'spicy'], foodTags: ['healthy', 'budget_friendly'],
        allergens: [],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ss3', name:'Plain Dosa',
        description:'Classic thin crispy dosa, chutneys',
        price:50,  category:'Dosas',  isVeg:true, inStock:true,
        preparationTime: 12,
        ingredients: ['rice', 'urad dal', 'fenugreek seeds', 'salt', 'oil', 'coconut chutney', 'sambar'],
        ingredientDescriptions: 'Classic thin crispy fermented rice-lentil crepe with coconut chutney and sambar',
        caloriesKcal: 180, proteinGrams: 5, carbohydratesGrams: 30, fatGrams: 5, servingSizeGrams: 180,
        fiberGrams: 2, sugarGrams: 2, sodiumMg: 320,
        dietaryType: 'vegan', spiceLevel: 'mild', sweetnessLevel: 'none',
        tasteTags: ['crispy', 'savory', 'tangy'], foodTags: ['healthy', 'low_calorie', 'budget_friendly'],
        allergens: [],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ss4', name:'Idli (2 pcs)',
        description:'Steamed rice cakes, sambar, chutney',
        price:45,  category:'Tiffin', isVeg:true, inStock:true,
        preparationTime: 10,
        ingredients: ['rice', 'urad dal', 'fenugreek seeds', 'salt', 'sambar', 'coconut chutney'],
        ingredientDescriptions: 'Soft steamed fermented rice-lentil cakes with sambar and coconut chutney',
        caloriesKcal: 160, proteinGrams: 6, carbohydratesGrams: 32, fatGrams: 1, servingSizeGrams: 200,
        fiberGrams: 2, sugarGrams: 1, sodiumMg: 380,
        dietaryType: 'vegan', spiceLevel: 'mild', sweetnessLevel: 'none',
        tasteTags: ['savory', 'tangy'], foodTags: ['healthy', 'low_calorie', 'low_fat', 'budget_friendly', 'high_protein'],
        allergens: [],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ss5', name:'Medu Vada',
        description:'Crispy lentil fritter, sambar',
        price:40,  category:'Tiffin', isVeg:true, inStock:true,
        preparationTime: 12,
        ingredients: ['urad dal', 'rice flour', 'green chilli', 'ginger', 'curry leaves', 'pepper', 'oil', 'sambar'],
        ingredientDescriptions: 'Crispy fried urad dal fritters with sambar',
        caloriesKcal: 220, proteinGrams: 8, carbohydratesGrams: 22, fatGrams: 12, servingSizeGrams: 150,
        fiberGrams: 3, sugarGrams: 1, sodiumMg: 420,
        dietaryType: 'vegan', spiceLevel: 'medium', sweetnessLevel: 'none',
        tasteTags: ['crispy', 'savory', 'spicy'], foodTags: ['high_protein', 'budget_friendly'],
        allergens: [],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ss6', name:'Curd Rice',
        description:'Tempered yoghurt rice, pomegranate',
        price:65,  category:'Rice',   isVeg:true, inStock:true,
        preparationTime: 8,
        ingredients: ['rice', 'curd', 'milk', 'mustard seeds', 'curry leaves', 'green chilli', 'ginger', 'pomegranate', 'coriander'],
        ingredientDescriptions: 'Cool tempered yoghurt rice with pomegranate seeds',
        caloriesKcal: 280, proteinGrams: 10, carbohydratesGrams: 42, fatGrams: 8, servingSizeGrams: 300,
        fiberGrams: 2, sugarGrams: 8, sodiumMg: 320,
        dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'tangy', 'creamy', 'sweet'], foodTags: ['healthy', 'filling', 'high_protein'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'ss7', name:'Filter Coffee',
        description:'South-Indian decoction, frothy milk',
        price:25,  category:'Drinks', isVeg:true, inStock:true,
        preparationTime: 5,
        ingredients: ['coffee powder', 'chicory', 'milk', 'sugar', 'water'],
        ingredientDescriptions: 'Traditional South Indian filter coffee decoction with frothy milk',
        caloriesKcal: 90, proteinGrams: 3, carbohydratesGrams: 12, fatGrams: 3, servingSizeGrams: 150,
        fiberGrams: 0, sugarGrams: 10, sodiumMg: 40,
        dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'medium',
        tasteTags: ['sweet', 'creamy', 'aromatic'], foodTags: ['budget_friendly'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
    ]
  },
  {
    outletId: 'sn', name: 'Snapeats', icon: '🥪',
    cuisine: 'Snacks · Sandwiches · Beverages', waitTime: '5–8 min',
    status: 'open', color: '#e8eef8', dotColor: '#2a6db5',
    upiId:    'snapeats@ybl',
    upiName:  'Snapeats',
    upiQrUrl: '/uploads/qr/sn.png',
    categories: ['Sandwiches','Snacks','Cold Drinks'],
    menu: [
      {
        itemCode:'sn1', name:'Grilled Veg Sandwich',
        description:'Cheese, peppers, sourdough',
        price:65,  category:'Sandwiches',  isVeg:true,  inStock:true,
        preparationTime: 8,
        ingredients: ['sourdough bread', 'cheese', 'bell pepper', 'onion', 'tomato', 'butter', 'herbs'],
        ingredientDescriptions: 'Grilled sourdough with melted cheese, roasted peppers, and fresh vegetables',
        caloriesKcal: 380, proteinGrams: 16, carbohydratesGrams: 38, fatGrams: 18, servingSizeGrams: 200,
        fiberGrams: 3, sugarGrams: 5, sodiumMg: 720,
        dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'none',
        tasteTags: ['cheesy', 'savory', 'crispy'], foodTags: ['filling', 'high_protein'],
        allergens: ['gluten', 'dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'sn2', name:'Chicken Wrap',
        description:'Tandoori chicken, mint mayo',
        price:100, category:'Sandwiches',  isVeg:false, inStock:true,
        preparationTime: 10,
        ingredients: ['whole wheat wrap', 'tandoori chicken', 'mint mayo', 'lettuce', 'onion', 'tomato'],
        ingredientDescriptions: 'Whole wheat wrap filled with tandoori chicken, fresh vegetables, and mint yogurt sauce',
        caloriesKcal: 420, proteinGrams: 28, carbohydratesGrams: 42, fatGrams: 14, servingSizeGrams: 220,
        fiberGrams: 4, sugarGrams: 4, sodiumMg: 680,
        dietaryType: 'non_vegetarian', spiceLevel: 'medium', sweetnessLevel: 'none',
        tasteTags: ['savory', 'spicy', 'tangy', 'creamy'], foodTags: ['high_protein', 'filling'],
        allergens: ['gluten', 'dairy', 'eggs'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'sn3', name:'Club Sandwich',
        description:'Triple-decker, egg, cheese, veggies',
        price:90,  category:'Sandwiches',  isVeg:false, inStock:true,
        preparationTime: 10,
        ingredients: ['bread', 'egg', 'cheese', 'lettuce', 'tomato', 'cucumber', 'mayo', 'butter'],
        ingredientDescriptions: 'Triple-decker sandwich with egg, cheese, and fresh vegetables',
        caloriesKcal: 450, proteinGrams: 18, carbohydratesGrams: 48, fatGrams: 22, servingSizeGrams: 250,
        fiberGrams: 4, sugarGrams: 6, sodiumMg: 780,
        dietaryType: 'egg', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'creamy', 'cheesy'], foodTags: ['filling', 'high_protein'],
        allergens: ['gluten', 'dairy', 'eggs'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'sn4', name:'Peri-Peri Fries',
        description:'Crinkle cut, house seasoning',
        price:70,  category:'Snacks',       isVeg:true,  inStock:true,
        preparationTime: 8,
        ingredients: ['potato', 'peri-peri seasoning', 'oil', 'salt', 'herbs'],
        ingredientDescriptions: 'Crispy crinkle-cut fries tossed in house peri-peri seasoning',
        caloriesKcal: 320, proteinGrams: 4, carbohydratesGrams: 42, fatGrams: 16, servingSizeGrams: 150,
        fiberGrams: 3, sugarGrams: 1, sodiumMg: 580,
        dietaryType: 'vegan', spiceLevel: 'hot', sweetnessLevel: 'none',
        tasteTags: ['spicy', 'crispy', 'savory'], foodTags: ['budget_friendly'],
        allergens: [],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'sn5', name:'Samosa (2)',
        description:'Spiced potato, tamarind chutney',
        price:30,  category:'Snacks',       isVeg:true,  inStock:true,
        preparationTime: 5,
        ingredients: ['wheat flour', 'potato', 'peas', 'cumin', 'coriander', 'ginger', 'green chilli', 'oil', 'tamarind chutney'],
        ingredientDescriptions: 'Crispy triangular pastries filled with spiced potato and peas, served with tamarind chutney',
        caloriesKcal: 280, proteinGrams: 5, carbohydratesGrams: 32, fatGrams: 15, servingSizeGrams: 120,
        fiberGrams: 3, sugarGrams: 4, sodiumMg: 420,
        dietaryType: 'vegan', spiceLevel: 'medium', sweetnessLevel: 'low',
        tasteTags: ['spicy', 'crispy', 'savory', 'tangy'], foodTags: ['budget_friendly'],
        allergens: ['gluten'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'sn6', name:'Cold Coffee',
        description:'House blend, sweetened, iced',
        price:60,  category:'Cold Drinks',  isVeg:true,  inStock:true,
        preparationTime: 3,
        ingredients: ['coffee', 'milk', 'sugar', 'ice', 'chocolate syrup'],
        ingredientDescriptions: 'Chilled house blend coffee with milk and chocolate syrup',
        caloriesKcal: 180, proteinGrams: 5, carbohydratesGrams: 25, fatGrams: 6, servingSizeGrams: 250,
        fiberGrams: 0, sugarGrams: 22, sodiumMg: 80,
        dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'high',
        tasteTags: ['sweet', 'creamy', 'bitter'], foodTags: ['budget_friendly'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'sn7', name:'Mango Lassi',
        description:'Fresh mango, thick curd, chilled',
        price:55,  category:'Cold Drinks',  isVeg:true,  inStock:true,
        preparationTime: 3,
        ingredients: ['mango pulp', 'curd', 'milk', 'sugar', 'cardamom'],
        ingredientDescriptions: 'Creamy blended mango yogurt drink with cardamom',
        caloriesKcal: 220, proteinGrams: 7, carbohydratesGrams: 35, fatGrams: 5, servingSizeGrams: 250,
        fiberGrams: 2, sugarGrams: 30, sodiumMg: 60,
        dietaryType: 'vegetarian', spiceLevel: 'none', sweetnessLevel: 'high',
        tasteTags: ['sweet', 'creamy', 'tangy'], foodTags: ['healthy', 'high_protein'],
        allergens: ['dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
    ]
  },
  {
    outletId: 'hs', name: 'Hotspot', icon: '🌮',
    cuisine: 'Burgers · Fast Food · Wraps', waitTime: 'Opens 4:00 PM',
    status: 'closed', color: '#f0ece8', dotColor: '#8b6a4a',
    upiId:    'hotspot@ybl',
    upiName:  'Hotspot',
    upiQrUrl: '/uploads/qr/hs.png',
    categories: ['Burgers','Wraps','Sides'],
    menu: [
      {
        itemCode:'hs1', name:'Classic Veg Burger',
        description:'Aloo tikki, coleslaw, sesame bun',
        price:80,  category:'Burgers', isVeg:true,  inStock:true,
        preparationTime: 10,
        ingredients: ['burger bun', 'potato tikki', 'coleslaw', 'cheese slice', 'tomato', 'onion', 'mayo', 'sesame seeds'],
        ingredientDescriptions: 'Soft sesame bun with crispy potato tikki, creamy coleslaw, and cheese',
        caloriesKcal: 420, proteinGrams: 10, carbohydratesGrams: 52, fatGrams: 20, servingSizeGrams: 220,
        fiberGrams: 4, sugarGrams: 8, sodiumMg: 780,
        dietaryType: 'vegetarian', spiceLevel: 'mild', sweetnessLevel: 'low',
        tasteTags: ['savory', 'cheesy', 'crispy', 'creamy'], foodTags: ['filling', 'budget_friendly'],
        allergens: ['gluten', 'dairy', 'eggs'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hs2', name:'Chicken Zinger',
        description:'Crispy fried chicken, sriracha mayo',
        price:120, category:'Burgers', isVeg:false, inStock:true,
        preparationTime: 12,
        ingredients: ['burger bun', 'chicken breast', 'flour', 'spices', 'sriracha mayo', 'lettuce', 'cheese slice', 'pickles'],
        ingredientDescriptions: 'Crispy fried chicken breast with spicy sriracha mayo, lettuce, and cheese in a sesame bun',
        caloriesKcal: 580, proteinGrams: 32, carbohydratesGrams: 48, fatGrams: 28, servingSizeGrams: 250,
        fiberGrams: 3, sugarGrams: 6, sodiumMg: 1100,
        dietaryType: 'non_vegetarian', spiceLevel: 'hot', sweetnessLevel: 'low',
        tasteTags: ['spicy', 'crispy', 'savory', 'cheesy', 'creamy'], foodTags: ['high_protein', 'filling'],
        allergens: ['gluten', 'dairy', 'eggs'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hs3', name:'Mexican Wrap',
        description:'Beans, corn, jalapeños, sour cream',
        price:90,  category:'Wraps',   isVeg:true,  inStock:true,
        preparationTime: 8,
        ingredients: ['tortilla wrap', 'black beans', 'corn', 'jalapenos', 'sour cream', 'lettuce', 'tomato', 'cheese', 'spices'],
        ingredientDescriptions: 'Soft tortilla wrap with black beans, corn, jalapeños, sour cream, and fresh vegetables',
        caloriesKcal: 380, proteinGrams: 14, carbohydratesGrams: 48, fatGrams: 16, servingSizeGrams: 220,
        fiberGrams: 8, sugarGrams: 5, sodiumMg: 680,
        dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'low',
        tasteTags: ['spicy', 'savory', 'creamy', 'tangy', 'cheesy'], foodTags: ['healthy', 'high_protein', 'high_fiber', 'filling'],
        allergens: ['gluten', 'dairy'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
      {
        itemCode:'hs4', name:'Loaded Nachos',
        description:'Cheese sauce, jalapeños, salsa',
        price:85,  category:'Sides',   isVeg:true,  inStock:true,
        preparationTime: 8,
        ingredients: ['tortilla chips', 'cheese sauce', 'jalapenos', 'salsa', 'sour cream', 'spring onion'],
        ingredientDescriptions: 'Crispy tortilla chips loaded with warm cheese sauce, jalapeños, salsa, and sour cream',
        caloriesKcal: 480, proteinGrams: 12, carbohydratesGrams: 45, fatGrams: 28, servingSizeGrams: 200,
        fiberGrams: 4, sugarGrams: 5, sodiumMg: 920,
        dietaryType: 'vegetarian', spiceLevel: 'medium', sweetnessLevel: 'low',
        tasteTags: ['cheesy', 'spicy', 'crispy', 'savory', 'tangy', 'creamy'], foodTags: ['filling'],
        allergens: ['dairy', 'gluten'],
        nutritionSource: 'recipe_calculated', nutritionVerified: false, nutritionLastUpdated: new Date(), nutritionConfidence: 'Estimated'
      },
    ]
  },
  ...NEW_OUTLETS_DATA
];

// ─── Staff accounts (one per outlet) ────────────────────────────────────────
const STAFF_DATA = [
  { name:'IK Staff',  email:'staff.ik@bennett.edu.in',  password:'staff123', outletId:'ik', staffId:'IK-STAFF-001' },
  { name:'HC Staff',  email:'staff.hc@bennett.edu.in',  password:'staff123', outletId:'hc', staffId:'HC-STAFF-001' },
  { name:'SS Staff',  email:'staff.ss@bennett.edu.in',  password:'staff123', outletId:'ss', staffId:'SS-STAFF-001' },
  { name:'SN Staff',  email:'staff.sn@bennett.edu.in',  password:'staff123', outletId:'sn', staffId:'SN-STAFF-001' },
  { name:'HS Staff',  email:'staff.hs@bennett.edu.in',  password:'staff123', outletId:'hs', staffId:'HS-STAFF-001' },
  ...NEW_STAFF_DATA
];

// ─── Demo student accounts ────────────────────────────────────────────────
const STUDENTS_DATA = [
  {
    name: 'Prikshit Sharma',
    email: 'prikshit@bennett.edu.in',
    password: 'password',
    enrollmentNo: 'S24CSEU1823'
  },
  {
    name: 'Aryan Sharma',
    email: 'aryan.sharma@bennett.edu.in',
    password: 'password',
    enrollmentNo: 'E21CSE001'
  },
  {
    name: 'Student Sailor',
    email: 'student@bennett.edu.in',
    password: 'password',
    enrollmentNo: 'E21CSE002'
  },
  {
    name: 'Arsh Kumar',
    email: 'S24CSEU1785@bennett.edu.in',
    password: 'password',
    enrollmentNo: 'E21CSE003'
  }
];

async function seed(disconnectAfter = true) {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }

  console.log('\n🌱  Seeding Hungry Helm database...\n');

  // Clear existing data
  await Outlet.deleteMany({});
  await User.deleteMany({});
  console.log('🗑   Cleared existing outlets, staff, and student accounts');

  // Seed outlets
  await Outlet.insertMany(OUTLETS_DATA);
  console.log(`✅  Seeded ${OUTLETS_DATA.length} outlets`);

  // Seed staff accounts
  for (const s of STAFF_DATA) {
    await User.create({ ...s, role: 'staff' });
  }
  console.log(`✅  Seeded ${STAFF_DATA.length} staff accounts`);

  // Seed student accounts
  for (const st of STUDENTS_DATA) {
    await User.create({ ...st, role: 'student' });
  }
  console.log(`✅  Seeded ${STUDENTS_DATA.length} student accounts`);

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📋  DEMO LOGIN CREDENTIALS\n');
  console.log('  🎓 Student (password for all: password)');
  STUDENTS_DATA.forEach(st =>
    console.log(`     ${st.name.padEnd(16)} email: ${st.email}`)
  );
  console.log('\n  👷 Staff (password for all: staff123)');
  STAFF_DATA.forEach(s =>
    console.log(`     ${s.outletId.toUpperCase().padEnd(4)}  staffId: ${s.staffId.padEnd(14)}  email: ${s.email}`)
  );
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  if (disconnectAfter) {
    mongoose.disconnect();
  }
}

if (require.main === module) {
  seed(true).catch(err => { console.error(err); process.exit(1); });
}

module.exports = { seed, OUTLETS_DATA, STAFF_DATA, STUDENTS_DATA };
