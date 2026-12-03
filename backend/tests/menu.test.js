/**
 * Menu & Outlet Tests
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const Outlet = require('../models/Outlet');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

describe('Menu & Outlets', () => {
  let server;
  let studentToken, staffToken;
  let studentUser, staffUser;

  beforeAll(async () => {
    server = app.listen(0);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    await Outlet.deleteMany({});
    await User.deleteMany({});

    // Create test users
    studentUser = await User.create({
      name: 'Test Student',
      email: 'student@bennett.edu.in',
      password: await bcrypt.hash('password123', 12),
      role: 'student'
    });

    staffUser = await User.create({
      name: 'Test Staff',
      email: 'staff@bennett.edu.in',
      password: await bcrypt.hash('staff123', 12),
      role: 'staff',
      outletId: 'ik',
      staffId: 'IK-STAFF-001'
    });

    // Create test outlets
    await Outlet.insertMany([
      {
        outletId: 'ik',
        name: 'Infinity Kitchens',
        icon: '🍛',
        cuisine: 'North Indian',
        waitTime: '15–20 min',
        status: 'open',
        categories: ['Mains'],
        menu: [
          {
            itemCode: 'ik1',
            name: 'Butter Chicken',
            description: 'Tomato cream gravy',
            price: 150,
            category: 'Mains',
            isVeg: false,
            inStock: true,
            caloriesKcal: 480,
            proteinGrams: 28,
            dietaryType: 'non_vegetarian',
            spiceLevel: 'mild',
            tasteTags: ['savory', 'creamy', 'spicy'],
            foodTags: ['filling', 'high_protein'],
            allergens: ['dairy'],
            nutritionConfidence: 'Estimated'
          },
          {
            itemCode: 'ik2',
            name: 'Dal Makhani',
            description: 'Slow-cooked lentils',
            price: 110,
            category: 'Mains',
            isVeg: true,
            inStock: true,
            caloriesKcal: 320,
            proteinGrams: 14,
            dietaryType: 'vegetarian',
            spiceLevel: 'mild',
            tasteTags: ['savory', 'creamy'],
            foodTags: ['high_protein', 'healthy'],
            allergens: ['dairy'],
            nutritionConfidence: 'Estimated'
          }
        ]
      },
      {
        outletId: 'ss',
        name: 'Southern Stories',
        icon: '🌶️',
        cuisine: 'South Indian',
        waitTime: '20–25 min',
        status: 'open',
        categories: ['Dosas'],
        menu: [
          {
            itemCode: 'ss1',
            name: 'Masala Dosa',
            description: 'Crisp rice crepe',
            price: 70,
            category: 'Dosas',
            isVeg: true,
            inStock: true,
            caloriesKcal: 320,
            proteinGrams: 8,
            dietaryType: 'vegan',
            spiceLevel: 'medium',
            tasteTags: ['crispy', 'savory', 'spicy'],
            foodTags: ['healthy', 'budget_friendly'],
            allergens: [],
            nutritionConfidence: 'Estimated'
          }
        ]
      }
    ]);

    const jwt = require('jsonwebtoken');
    studentToken = jwt.sign({ id: studentUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    staffToken = jwt.sign({ id: staffUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  });

  describe('GET /api/outlets', () => {
    it('should return all outlets with menus', async () => {
      const res = await request(server)
        .get('/api/outlets')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.outlets.length).toBe(2);
      expect(res.body.outlets[0].menu.length).toBeGreaterThan(0);
    });

    it('should include nutritional information in menu items', async () => {
      const res = await request(server)
        .get('/api/outlets')
        .set('Authorization', `Bearer ${studentToken}`);

      const item = res.body.outlets[0].menu[0];
      expect(item.caloriesKcal).toBe(480);
      expect(item.proteinGrams).toBe(28);
      expect(item.dietaryType).toBe('non_vegetarian');
      expect(item.spiceLevel).toBe('mild');
      expect(item.tasteTags).toContain('savory');
      expect(item.foodTags).toContain('high_protein');
      expect(item.allergens).toContain('dairy');
      expect(item.nutritionConfidence).toBe('Estimated');
    });
  });

  describe('GET /api/outlets/:outletId', () => {
    it('should return single outlet with full menu', async () => {
      const res = await request(server)
        .get('/api/outlets/ik')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.outlet.outletId).toBe('ik');
      expect(res.body.outlet.menu.length).toBe(2);
    });

    it('should return 404 for non-existent outlet', async () => {
      const res = await request(server)
        .get('/api/outlets/nonexistent')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Staff menu management', () => {
    it('should allow staff to add menu item with nutrition', async () => {
      const res = await request(server)
        .post('/api/outlets/ik/menu')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Test Item',
          description: 'Test description',
          price: 100,
          category: 'Mains',
          isVeg: true,
          inStock: true,
          caloriesKcal: 250,
          proteinGrams: 10,
          dietaryType: 'vegetarian',
          spiceLevel: 'medium',
          tasteTags: ['spicy', 'savory'],
          foodTags: ['healthy'],
          allergens: ['gluten'],
          nutritionSource: 'recipe_calculated',
          nutritionVerified: false
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.item.caloriesKcal).toBe(250);
      expect(res.body.item.proteinGrams).toBe(10);
      expect(res.body.item.dietaryType).toBe('vegetarian');
    });

    it('should reject staff adding to another outlet', async () => {
      const res = await request(server)
        .post('/api/outlets/ss/menu')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Test',
          price: 100,
          category: 'Test'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('should allow staff to update item nutrition', async () => {
      // First add an item
      const addRes = await request(server)
        .post('/api/outlets/ik/menu')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          name: 'Original',
          price: 50,
          category: 'Test',
          isVeg: true
        });

      const itemId = addRes.body.item._id;

      // Update with nutrition
      const res = await request(server)
        .patch(`/api/outlets/ik/menu/${itemId}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          caloriesKcal: 300,
          proteinGrams: 15,
          dietaryType: 'vegan',
          spiceLevel: 'hot',
          nutritionVerified: true
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.item.caloriesKcal).toBe(300);
      expect(res.body.item.proteinGrams).toBe(15);
      expect(res.body.item.dietaryType).toBe('vegan');
      expect(res.body.item.nutritionConfidence).toBe('Verified');
    });
  });
});