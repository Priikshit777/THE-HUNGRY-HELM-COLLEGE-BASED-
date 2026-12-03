/**
 * ML Integration & Multi-Outlet Expansion Tests
 * Verifies:
 * - All 6 new outlets + 5 original outlets (11 total) & custom menus
 * - Ordering/checkout on new outlets
 * - ML info & prediction endpoints (/api/ml/info, /api/ml/predict)
 * - Chatbot integration for all 8 Phase 7 queries
 */

const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../server');
const Outlet = require('../models/Outlet');
const User = require('../models/User');
const { seed } = require('../config/seed');
const { stopMlServer } = require('../services/mlService');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_minimum_32_characters_long_for_testing_purposes_only';
process.env.ML_DIR = process.env.ML_DIR || path.resolve(__dirname, '../../ml');

describe('ML Integration & Six New Outlets', () => {
  let server;
  let studentToken;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hungry_helm_ml_test');
    }
    await seed(false);
    const student = await User.findOne({ email: 'prikshit@bennett.edu.in' });
    studentToken = jwt.sign({ id: student._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    server = app.listen(0);
  }, 15000);

  afterAll(async () => {
    await Outlet.deleteMany({});
    await User.deleteMany({});
    if (server) await server.close();
    await mongoose.disconnect();
    stopMlServer();
  });

  test('1. All 11 outlets (5 existing + 6 new) appear with custom menus', async () => {
    const res = await request(server).get('/api/outlets');
    expect(res.status).toBe(200);
    expect(res.body.outlets.length).toBe(11);

    const names = res.body.outlets.map(o => o.name);
    ['THE MOMO BOX', 'B2B', 'Big Bear Bites', 'The Coffee Vault', 'Burritto Bros', 'EggsPert'].forEach(n => {
      expect(names).toContain(n);
    });

    const newCounts = {};
    res.body.outlets.forEach(o => {
      newCounts[o.outletId] = o.menu.length;
      expect(o.menu.length).toBeGreaterThanOrEqual(4);
    });
    expect(newCounts.mb).toBe(10);
    expect(newCounts.b2b).toBe(10);
    expect(newCounts.bbb).toBe(9);
    expect(newCounts.cv).toBe(12);
    expect(newCounts.bb).toBe(10);
    expect(newCounts.ep).toBe(10);
  });

  test('2. Orders can be placed for items from a new outlet (BURRITTO BROS)', async () => {
    const bbRes = await request(server).get('/api/outlets/bb');
    expect(bbRes.status).toBe(200);
    const burrito = bbRes.body.outlet.menu.find(m => m.itemCode === 'bb3');
    expect(burrito).toBeDefined();

    const orderRes = await request(server)
      .post('/api/orders')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        outletId: 'bb',
        items: [{ itemId: burrito._id, name: burrito.name, price: burrito.price, qty: 1 }]
      });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.success).toBe(true);
    expect(orderRes.body.order.outletId).toBe('bb');
  });

  test('3. ML info and prediction endpoints load artifacts and predict cleanly', async () => {
    const infoRes = await request(server).get('/api/ml/info');
    expect(infoRes.status).toBe(200);
    expect(infoRes.body.artifactsAvailable).toBe(true);
    expect(infoRes.body.classifier.best_model).toBe('RandomForestClassifier');
    expect(infoRes.body.regressor.best_model).toBe('LinearRegression');

    const predRes = await request(server)
      .post('/api/ml/predict')
      .send({ itemRef: 'bb3' });
    expect(predRes.status).toBe(200);
    expect(predRes.body.prediction.isModelPrediction).toBe(true);
    expect(predRes.body.databaseNutrition.isDatabaseValue).toBe(true);
    expect(predRes.body.databaseNutrition.name).toBe('Chicken Burrito');
    expect(predRes.body.prediction.calorieEstimation.predictedCaloriesPer100g).toBeGreaterThan(50);
  }, 15000);

  test('4. Chatbot answers all 8 Phase 7 queries using live DB & ML metadata', async () => {
    const queries = [
      { msg: 'Which outlet has the highest-protein meals?', expectRegex: /Chicken Rice Bowl|EGGS PERT|BIG BEAR BITES/i },
      { msg: 'Recommend a meal below 500 calories', expectRegex: /kcal/i },
      { msg: 'Compare Paneer Burrito and Chicken Burrito', expectRegex: /Paneer Burrito.*Chicken Burrito/is },
      { msg: 'Find budget-friendly meals', expectRegex: /₹/ },
      { msg: 'Which outlet serves burritos?', expectRegex: /BURRITTO BROS/i },
      { msg: 'Which meals contain eggs?', expectRegex: /Omelette|Egg/i },
      { msg: 'Explain a food-category prediction', expectRegex: /RandomForestClassifier/i },
      { msg: 'Explain the calorie estimation model', expectRegex: /LinearRegression/i }
    ];

    for (const q of queries) {
      const res = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: q.msg });
      expect(res.status).toBe(200);
      expect(res.body.response).toMatch(q.expectRegex);
    }
  });
});
