const mongoose = require('mongoose');

// ─── Common allergen list ───
const COMMON_ALLERGENS = [
  'peanuts', 'tree_nuts', 'dairy', 'gluten', 'soy', 'eggs', 'sesame', 'shellfish'
];

// Matches the item shape in script.js: {id,n,d,p,c,v,stock}
const menuItemSchema = new mongoose.Schema({
  itemCode:    { type: String },          // original id from frontend e.g. 'ik1'
  name:        { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  price:       { type: Number, required: true, min: 0 },
  category:    { type: String, required: true },  // Mains, Rice, Breads, Noodles, etc.
  isVeg:       { type: Boolean, default: true },
  inStock:     { type: Boolean, default: true },
  imageUrl:    { type: String, default: null },

  // ─── Preparation ───
  preparationTime: { type: Number, default: 15 }, // minutes

  // ─── Ingredients ───
  ingredients: [{ type: String, trim: true }],
  ingredientDescriptions: { type: String, trim: true, default: '' }, // optional detailed descriptions

  // ─── Nutrition (per serving) ───
  caloriesKcal:     { type: Number, min: 0, default: null },
  proteinGrams:     { type: Number, min: 0, default: null },
  carbohydratesGrams: { type: Number, min: 0, default: null },
  fatGrams:         { type: Number, min: 0, default: null },
  servingSizeGrams: { type: Number, min: 0, default: null },
  fiberGrams:       { type: Number, min: 0, default: null },
  sugarGrams:       { type: Number, min: 0, default: null },
  sodiumMg:         { type: Number, min: 0, default: null },

  // ─── Food Characteristics ───
  dietaryType: { type: String, enum: ['vegetarian', 'vegan', 'non_vegetarian', 'egg'], default: 'vegetarian' },
  spiceLevel:  { type: String, enum: ['none', 'mild', 'medium', 'hot', 'extra_hot'], default: 'none' },
  sweetnessLevel: { type: String, enum: ['none', 'low', 'medium', 'high'], default: 'none' },
  tasteTags: [{ type: String, trim: true }], // e.g. 'spicy', 'sweet', 'sour', 'savory', 'tangy', 'cheesy', 'crispy', 'creamy'
  foodTags:  [{ type: String, trim: true }], // e.g. 'healthy', 'filling', 'high_protein', 'low_calorie', 'budget_friendly'

  // ─── Allergens ───
  allergens: [{ type: String, enum: COMMON_ALLERGENS }],

  // ─── Nutrition Data Reliability ───
  nutritionSource: { type: String, trim: true, default: '' }, // e.g. 'lab_verified', 'recipe_calculated', 'manufacturer', 'estimated'
  nutritionVerified: { type: Boolean, default: false },
  nutritionLastUpdated: { type: Date, default: null },
  nutritionConfidence: { type: String, enum: ['Verified', 'Estimated', 'Unavailable'], default: 'Unavailable' }
});

// Matches outlet shape in script.js: {id,name,icon,cuisine,wait,status,...}
const outletSchema = new mongoose.Schema({
  outletId:    { type: String, required: true, unique: true }, // 'ik','hc','ss','sn','hs'
  name:        { type: String, required: true },
  icon:        { type: String, default: '🍴' },
  cuisine:     { type: String, default: '' },
  waitTime:    { type: String, default: '10–15 min' },
  status:      { type: String, enum: ['open','busy','closed'], default: 'open' },
  color:       { type: String, default: '#e8f5e8' },
  dotColor:    { type: String, default: '#2d7a2d' },
  categories:  [{ type: String }],
  menu:        [menuItemSchema],

  // UPI Payment — filled in manually by you after collecting from each outlet owner
  upiId:       { type: String, default: null },  // e.g. 'infinitykitchens@ybl'
  upiQrUrl:    { type: String, default: null },  // path to QR image e.g. 'uploads/qr/ik.png'
  upiName:     { type: String, default: null },  // display name on payment screen e.g. 'Infinity Kitchens'
}, { timestamps: true });

module.exports = mongoose.model('Outlet', outletSchema);
