/**
 * Jest Test Setup
 * Configures test environment with in-memory MongoDB
 */

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;

// Setup before all tests
beforeAll(async () => {
  // Start in-memory MongoDB
  mongoServer = await MongoMemoryServer.create({
    instance: { dbName: 'hungry_helm_test' }
  });
  const uri = mongoServer.getUri();

  await mongoose.connect(uri);
  console.log('🧪 Test MongoDB connected');
});

// Cleanup after each test
afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

// Teardown after all tests
afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
  console.log('🧪 Test MongoDB disconnected');
});

// Global test utilities
global.testUtils = {
  // Create a test student user
  createStudent: async (overrides = {}) => {
    const User = require('../models/User');
    const bcrypt = require('bcryptjs');
    const passwordHash = await bcrypt.hash('password123', 12);
    return User.create({
      name: 'Test Student',
      email: `test${Date.now()}@bennett.edu.in`,
      password: passwordHash,
      role: 'student',
      enrollmentNo: 'E21TEST001',
      phone: '9876543210',
      ...overrides
    });
  },

  // Create a test staff user
  createStaff: async (outletId = 'ik', overrides = {}) => {
    const User = require('../models/User');
    const bcrypt = require('bcryptjs');
    const passwordHash = await bcrypt.hash('staff123', 12);
    return User.create({
      name: 'Test Staff',
      email: `staff${Date.now()}@bennett.edu.in`,
      password: passwordHash,
      role: 'staff',
      outletId,
      staffId: `${outletId.toUpperCase()}-STAFF-001`,
      ...overrides
    });
  },

  // Create test outlets with menu
  createOutlets: async () => {
    const Outlet = require('../models/Outlet');
    const outlets = [
      {
        outletId: 'ik',
        name: 'Infinity Kitchens',
        icon: '🍛',
        cuisine: 'North Indian · Thalis · Curries',
        waitTime: '15–20 min',
        status: 'open',
        color: '#e8f5e8',
        dotColor: '#2d7a2d',
        categories: ['Mains', 'Rice'],
        menu: [
          {
            itemCode: 'ik1',
            name: 'Butter Chicken',
            description: 'Tomato cream gravy, tender chicken',
            price: 150,
            category: 'Mains',
            isVeg: false,
            inStock: true,
            preparationTime: 20,
            caloriesKcal: 480,
            proteinGrams: 28,
            carbohydratesGrams: 15,
            fatGrams: 35,
            servingSizeGrams: 250,
            dietaryType: 'non_vegetarian',
            spiceLevel: 'mild',
            sweetnessLevel: 'low',
            tasteTags: ['savory', 'creamy', 'spicy'],
            foodTags: ['filling', 'high_protein'],
            allergens: ['dairy'],
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          },
          {
            itemCode: 'ik2',
            name: 'Dal Makhani',
            description: 'Overnight slow-cooked black lentils',
            price: 110,
            category: 'Mains',
            isVeg: true,
            inStock: true,
            preparationTime: 25,
            caloriesKcal: 320,
            proteinGrams: 14,
            carbohydratesGrams: 35,
            fatGrams: 14,
            servingSizeGrams: 250,
            dietaryType: 'vegetarian',
            spiceLevel: 'mild',
            sweetnessLevel: 'low',
            tasteTags: ['savory', 'creamy'],
            foodTags: ['high_protein', 'healthy', 'filling'],
            allergens: ['dairy'],
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          }
        ]
      },
      {
        outletId: 'ss',
        name: 'Southern Stories',
        icon: '🌶️',
        cuisine: 'South Indian · Dosas · Idli',
        waitTime: '20–25 min',
        status: 'open',
        color: '#fce8e8',
        dotColor: '#c05030',
        categories: ['Dosas', 'Tiffin'],
        menu: [
          {
            itemCode: 'ss1',
            name: 'Masala Dosa',
            description: 'Crisp rice crepe, spiced potato',
            price: 70,
            category: 'Dosas',
            isVeg: true,
            inStock: true,
            preparationTime: 18,
            caloriesKcal: 320,
            proteinGrams: 8,
            carbohydratesGrams: 48,
            fatGrams: 12,
            servingSizeGrams: 250,
            dietaryType: 'vegan',
            spiceLevel: 'medium',
            sweetnessLevel: 'none',
            tasteTags: ['crispy', 'savory', 'spicy', 'tangy'],
            foodTags: ['healthy', 'filling', 'budget_friendly'],
            allergens: [],
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          },
          {
            itemCode: 'ss4',
            name: 'Idli (2 pcs)',
            description: 'Steamed rice cakes, sambar, chutney',
            price: 45,
            category: 'Tiffin',
            isVeg: true,
            inStock: true,
            preparationTime: 10,
            caloriesKcal: 160,
            proteinGrams: 6,
            carbohydratesGrams: 32,
            fatGrams: 1,
            servingSizeGrams: 200,
            dietaryType: 'vegan',
            spiceLevel: 'mild',
            sweetnessLevel: 'none',
            tasteTags: ['savory', 'tangy'],
            foodTags: ['healthy', 'low_calorie', 'low_fat', 'budget_friendly', 'high_protein'],
            allergens: [],
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          }
        ]
      }
    ];

    return Outlet.insertMany(outlets);
  },

  // Generate JWT token for testing
  generateToken: (userId) => {
    const jwt = require('jsonwebtoken');
    return jwt.sign({ id: userId }, process.env.JWT_SECRET || 'test_secret_minimum_32_characters_long', { expiresIn: '7d' });
  },

  // Get auth header
  authHeader: (token) => ({ Authorization: `Bearer ${token}` })
};

// Set test environment variables
process.env.JWT_SECRET = 'test_secret_minimum_32_characters_long_for_testing_purposes_only';
process.env.JWT_EXPIRES_IN = '7d';
process.env.NODE_ENV = 'test';
process.env.AI_PROVIDER = 'fallback';