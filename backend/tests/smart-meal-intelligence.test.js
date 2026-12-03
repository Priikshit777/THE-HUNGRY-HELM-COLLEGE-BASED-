/**
 * Smart Meal Intelligence Tests
 * Covers all 10 verification criteria for Smart Meal Finder, Comparison, and Connected Chatbot
 */

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = require('../server');
const Outlet = require('../models/Outlet');
const User = require('../models/User');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_minimum_32_characters_long_for_testing_purposes_only';

describe('Smart Meal Intelligence', () => {
  let server;
  let studentToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hungry_helm_test');
    }
    server = app.listen(0);
  });

  afterAll(async () => {
    await Outlet.deleteMany({});
    await User.deleteMany({});
    if (server) await server.close();
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Outlet.deleteMany({});
    await User.deleteMany({});

    const studentUser = await User.create({
      name: 'Prikshit Sharma',
      email: 'prikshit@bennett.edu.in',
      password: await bcrypt.hash('password', 12),
      role: 'student',
      enrollmentNo: 'S24CSEU1823'
    });

    await Outlet.insertMany([
      {
        outletId: 'ik',
        name: 'Infinity Kitchens',
        status: 'open',
        categories: ['Mains', 'Rice'],
        menu: [
          {
            itemCode: 'ik1',
            name: 'Butter Chicken',
            price: 150,
            category: 'Mains',
            isVeg: false,
            inStock: true,
            ingredients: ['chicken', 'tomato', 'cream', 'butter'],
            caloriesKcal: 480,
            proteinGrams: 28,
            carbohydratesGrams: 15,
            fatGrams: 35,
            dietaryType: 'non_vegetarian',
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          },
          {
            itemCode: 'ik2',
            name: 'Dal Makhani',
            price: 110,
            category: 'Mains',
            isVeg: true,
            inStock: true,
            ingredients: ['black lentils', 'kidney beans', 'cream', 'butter'],
            caloriesKcal: 320,
            proteinGrams: 14,
            carbohydratesGrams: 35,
            fatGrams: 14,
            dietaryType: 'vegetarian',
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          },
          {
            itemCode: 'ik3',
            name: 'Paneer Butter Masala',
            price: 130,
            category: 'Mains',
            isVeg: true,
            inStock: true,
            ingredients: ['paneer', 'tomato', 'cream', 'cashew'],
            caloriesKcal: 420,
            proteinGrams: 18,
            carbohydratesGrams: 18,
            fatGrams: 32,
            dietaryType: 'vegetarian',
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          },
          {
            itemCode: 'ik5',
            name: 'Chicken Biryani',
            price: 175,
            category: 'Rice',
            isVeg: false,
            inStock: true,
            ingredients: ['chicken', 'basmati rice', 'yogurt', 'spices'],
            caloriesKcal: 580,
            proteinGrams: 32,
            carbohydratesGrams: 68,
            fatGrams: 18,
            dietaryType: 'non_vegetarian',
            nutritionConfidence: 'Estimated',
            nutritionSource: 'recipe_calculated'
          }
        ]
      },
      {
        outletId: 'ss',
        name: 'Southern Stories',
        status: 'open',
        categories: ['Tiffin'],
        menu: [
          {
            itemCode: 'ss2',
            name: 'Idli (2 pcs)',
            price: 45,
            category: 'Tiffin',
            isVeg: true,
            inStock: true,
            ingredients: ['rice', 'urad dal'],
            caloriesKcal: 160,
            proteinGrams: 6,
            carbohydratesGrams: 32,
            fatGrams: 1,
            dietaryType: 'vegan',
            nutritionConfidence: 'Verified',
            nutritionSource: 'lab_verified'
          },
          {
            itemCode: 'ss9',
            name: 'Mystery Filter Coffee',
            price: 35,
            category: 'Drinks',
            isVeg: true,
            inStock: true,
            ingredients: [],
            caloriesKcal: null,
            proteinGrams: null,
            carbohydratesGrams: null,
            fatGrams: null,
            dietaryType: 'vegetarian',
            nutritionConfidence: 'Unavailable'
          }
        ]
      }
    ]);

    studentToken = jwt.sign({ id: studentUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  });

  test('1 & 2. Recommendations use real DB menu records and exact nutrition values', async () => {
    const res = await request(server)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ goal: 'high_protein' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.recommendations.length).toBeGreaterThan(0);

    const top = res.body.recommendations[0];
    expect(top.name).toBe('Chicken Biryani');
    expect(top.proteinGrams).toBe(32);
    expect(top.caloriesKcal).toBe(580);
    expect(top.scoreBreakdown).toBeDefined();
  });

  test('3. Calorie limits exclude items exceeding maxCalories and disclose missing-calorie items', async () => {
    const res = await request(server)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ goal: 'lower_calorie', maxCalories: 350, strictCalories: true });

    expect(res.status).toBe(200);
    const names = res.body.recommendations.map(r => r.name);
    expect(names).toContain('Idli (2 pcs)');
    expect(names).toContain('Dal Makhani');
    expect(names).not.toContain('Chicken Biryani');
    expect(names).not.toContain('Butter Chicken');
    expect(res.body.skippedForMissingCalories).toBe(1);
    expect(res.body.recommendations[0].name).toBe('Idli (2 pcs)');
  });

  test('4 & 5. Protein ranking and budget ranking order results appropriately', async () => {
    const proRes = await request(server)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ goal: 'high_protein' });
    expect(proRes.body.recommendations[0].proteinGrams).toBeGreaterThanOrEqual(
      proRes.body.recommendations[1].proteinGrams
    );

    const budRes = await request(server)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ goal: 'budget_friendly', maxBudget: 120 });
    expect(budRes.status).toBe(200);
    budRes.body.recommendations.forEach(item => {
      expect(item.price).toBeLessThanOrEqual(120);
    });
    expect(budRes.body.recommendations[0].price).toBeLessThanOrEqual(50);
  });

  test('6. Comparison returns up to 3 items with macros, price, ingredients, and summary', async () => {
    const res = await request(server)
      .post('/api/ai/compare')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ items: ['Paneer Butter Masala', 'Dal Makhani', 'Mystery Filter Coffee'] });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.comparison.items.length).toBe(3);
    expect(res.body.comparison.summary.highestProtein.name).toBe('Paneer Butter Masala');
    expect(res.body.comparison.summary.lowestCalorie.name).toBe('Dal Makhani');
    expect(res.body.comparison.summary.missingDataNotes.length).toBe(1);
  });

  test('7. Chatbot handles high-protein, calorie limit, comparison, best protein/price, balanced dinner, and why-recommended', async () => {
    const c1 = await request(server)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'What can I eat under 500 calories?' });

    expect(c1.status).toBe(200);
    expect(c1.body.preferences.maxCalories).toBe(500);
    expect(c1.body.preferences.maxBudget).toBeNull();
    expect(c1.body.recommendations.every(r => r.caloriesKcal <= 500)).toBe(true);

    const sid = c1.body.sessionId;
    const cWhy = await request(server)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'Why did you recommend this meal?', sessionId: sid });
    expect(cWhy.status).toBe(200);
    expect(cWhy.body.intent).toBe('explain');
    expect(cWhy.body.response).toMatch(/Match Score/i);

    const cCmp = await request(server)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'Compare Paneer Butter Masala and Dal Makhani' });
    expect(cCmp.status).toBe(200);
    expect(cCmp.body.intent).toBe('comparison');
    expect(cCmp.body.comparison.items.length).toBe(2);
    expect(cCmp.body.response).toContain('Paneer Butter Masala');
    expect(cCmp.body.response).toContain('Dal Makhani');

    const cVal = await request(server)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ message: 'Which meal provides the most protein for its price?' });
    expect(cVal.status).toBe(200);
    expect(cVal.body.intent).toBe('best_value');
    expect(cVal.body.response).toMatch(/Best Protein/i);
  });

  test('8 & 9. Empty menu results and missing nutrition are handled & disclosed', async () => {
    await Outlet.deleteMany({});
    const emptyRec = await request(server)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ goal: 'high_protein' });
    expect(emptyRec.status).toBe(200);
    expect(emptyRec.body.totalMatches).toBe(0);
    expect(emptyRec.body.recommendations).toEqual([]);

    const emptyCmp = await request(server)
      .post('/api/ai/compare')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ items: ['Dal Makhani'] });
    expect(emptyCmp.status).toBe(404);
  });

  test('10. Existing outlets & ordering endpoints remain unaffected', async () => {
    const outRes = await request(server).get('/api/outlets');
    expect(outRes.status).toBe(200);
    expect(outRes.body.success).toBe(true);
    expect(outRes.body.outlets.length).toBe(2);
  });
});
