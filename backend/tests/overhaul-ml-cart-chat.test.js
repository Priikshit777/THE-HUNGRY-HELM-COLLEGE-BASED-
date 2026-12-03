/**
 * Comprehensive Engineering Overhaul Verification Suite
 * Tests:
 * - Persistent ML HTTP Service (health, info, prediction, invalid/missing/extreme inputs, serving scaling, KNN similarity)
 * - Intelligent Chatbot (context retention, nutrition scaling, cart add/remove/show/conflict, unknown/out-of-scope)
 * - Persistent MongoDB Cart & Checkout (add, qty +/-, multi-outlet 409 conflict, replace, checkout clears cart)
 * - Outlet & Menu Data Integrity (all 11 outlets, exact names, consistent isVeg/dietaryType)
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

describe('Hungry Helm Overhaul Verification', () => {
  let server;
  let studentToken;
  let studentUser;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect('mongodb://127.0.0.1:27017/hungry_helm_overhaul_test');
    }
    await seed(false);
    studentUser = await User.findOne({ email: 'prikshit@bennett.edu.in' });
    studentToken = jwt.sign({ id: studentUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    server = app.listen(0);
  }, 20000);

  afterAll(async () => {
    await Outlet.deleteMany({});
    await User.deleteMany({});
    if (server) await server.close();
    await mongoose.disconnect();
    stopMlServer();
  });

  describe('1. Outlet & Menu Data Integrity', () => {
    test('All 11 outlets exist with exact expected names and consistent veg flags', async () => {
      const res = await request(server).get('/api/outlets');
      expect(res.status).toBe(200);
      expect(res.body.outlets.length).toBe(11);

      const names = res.body.outlets.map(o => o.name);
      ['THE MOMO BOX', 'B2B', 'Big Bear Bites', 'The Coffee Vault', 'Burritto Bros', 'EggsPert'].forEach(n => {
        expect(names).toContain(n);
      });

      res.body.outlets.forEach(o => {
        expect(o.menu.length).toBeGreaterThanOrEqual(4);
        o.menu.forEach(m => {
          const expectedVeg = ['vegetarian', 'vegan'].includes(m.dietaryType);
          expect(m.isVeg).toBe(expectedVeg);
          expect(m.servingSizeGrams).toBeGreaterThan(0);
        });
      });
    });
  });

  describe('2. Persistent ML Service & Similar-Food KNN', () => {
    test('Health & Info endpoints report loaded v2.0 artifacts and datasets', async () => {
      const hRes = await request(server).get('/api/ml/health');
      expect(hRes.status).toBe(200);
      expect(hRes.body.ok).toBe(true);
      expect(hRes.body.modelsLoaded).toBe(true);

      const iRes = await request(server).get('/api/ml/info');
      expect(iRes.status).toBe(200);
      expect(iRes.body.classifier.best_model).toBe('RandomForestClassifier');
      expect(iRes.body.regressor.best_model).toBe('LinearRegression');
      expect(iRes.body.similarity.hf_knn_records).toBe(2305);
    }, 25000);

    test('Paneer Momos prediction includes lowConfidenceWarning, Atwater comparison, serving scaling & KNN', async () => {
      const res = await request(server)
        .post('/api/ml/predict')
        .send({ itemRef: 'mb2', servingSizeGrams: 380 });

      expect(res.status).toBe(200);
      const pred = res.body.prediction;
      expect(pred.isModelPrediction).toBe(true);
      expect(res.body.databaseNutrition.name).toBe('Paneer Momos');
      expect(res.body.databaseNutrition.isDatabaseValue).toBe(true);
      expect(pred.categoryPrediction.lowConfidenceWarning).toBeTruthy();
      expect(pred.servingScaledInput.servingSizeGrams).toBe(380);
      expect(pred.servingScaledInput.perServing.protein).toBeCloseTo(28, 0);
      expect(pred.calorieEstimation.atwaterFormulaPer100g).toBeGreaterThan(150);
      expect(pred.similarFoods.length).toBe(5);
      expect(pred.similarCookedReferences.length).toBe(3);
    }, 10000);

    test('Missing fiber handled cleanly; invalid & extreme inputs return 400', async () => {
      const missingFib = await request(server)
        .post('/api/ml/predict')
        .send({ protein: 10, carbs: 20, fat: 5, fiber: null, servingSizeGrams: 150 });
      expect(missingFib.status).toBe(200);
      expect(missingFib.body.prediction.calorieEstimation.predictedCaloriesPer100g).toBeGreaterThan(100);

      const negInput = await request(server)
        .post('/api/ml/predict')
        .send({ protein: -5, carbs: 20, fat: 5 });
      expect(negInput.status).toBe(400);

      const extremeInput = await request(server)
        .post('/api/ml/predict')
        .send({ protein: 500, carbs: 20, fat: 5 });
      expect(extremeInput.status).toBe(400);
    });

    test('Standalone /api/ml/similar returns cosine similarity matches', async () => {
      const res = await request(server)
        .post('/api/ml/similar')
        .send({ itemRef: 'ik2', topK: 4 });
      expect(res.status).toBe(200);
      expect(res.body.similarFoods.length).toBe(4);
      expect(res.body.similarFoods[0].similarityScore).toBeGreaterThan(0.5);
    });
  });

  describe('3. Persistent Cart & Multi-Outlet Checkout', () => {
    test('Add, duplicate increment, update qty, multi-outlet 409 conflict, replace, checkout & clear', async () => {
      await request(server).delete('/api/cart').set('Authorization', `Bearer ${studentToken}`);

      // Add Paneer Momos (mb2)
      const a1 = await request(server)
        .post('/api/cart/add')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ itemId: 'mb2', outletId: 'mb', qty: 1 });
      expect(a1.status).toBe(200);
      expect(a1.body.cart.totalQty).toBe(1);
      expect(a1.body.cart.outletId).toBe('mb');

      // Add duplicate Paneer Momos
      const a2 = await request(server)
        .post('/api/cart/add')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ itemId: 'mb2', outletId: 'mb', qty: 2 });
      expect(a2.status).toBe(200);
      expect(a2.body.cart.totalQty).toBe(3);

      // Decrease qty to 2
      const upd = await request(server)
        .patch('/api/cart/item')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ itemId: 'mb2', qty: 2 });
      expect(upd.status).toBe(200);
      expect(upd.body.cart.totalQty).toBe(2);
      expect(upd.body.cart.totalAmount).toBe(200);

      // Attempt adding from EggsPert (ep1) -> 409 conflict
      const conflict = await request(server)
        .post('/api/cart/add')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ itemId: 'ep1', outletId: 'ep', qty: 1 });
      expect(conflict.status).toBe(409);
      expect(conflict.body.conflict).toBe(true);

      // Explicitly replace cart with EggsPert
      const replaced = await request(server)
        .post('/api/cart/add')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ itemId: 'ep1', outletId: 'ep', qty: 1, replaceCart: true });
      expect(replaced.status).toBe(200);
      expect(replaced.body.cart.outletId).toBe('ep');
      expect(replaced.body.cart.totalQty).toBe(1);

      // Checkout via POST /api/orders clears backend cart
      const ord = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ep',
          items: [{ itemId: replaced.body.cart.items[0].menuItemId, qty: 1 }]
        });
      expect(ord.status).toBe(201);

      const postCart = await request(server)
        .get('/api/cart')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(postCart.body.cart.totalQty).toBe(0);
    });
  });

  describe('4. Intelligent Conversational Chatbot', () => {
    test('Maintains context across turns, scales servings, modifies cart, handles unknown & out-of-scope', async () => {
      await request(server).delete('/api/cart').set('Authorization', `Bearer ${studentToken}`);

      // Turn 1: High protein
      const t1 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Suggest something high in protein' });
      expect(t1.status).toBe(200);
      expect(t1.body.recommendations.length).toBeGreaterThan(0);
      const sid = t1.body.sessionId;

      // Turn 2: Contextual follow-up
      const t2 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Which one is cheapest?', sessionId: sid });
      expect(t2.status).toBe(200);
      expect(t2.body.intent).toBe('contextual_followup');
      expect(t2.body.response).toMatch(/cheapest option/i);

      // Turn 3: Serving scaling
      const t3 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'How much will the nutritional values change if I order two servings?', sessionId: sid });
      expect(t3.status).toBe(200);
      expect(t3.body.intent).toBe('nutrition_reasoning');
      expect(t3.body.response).toMatch(/2 servings of/i);

      // Turn 4: Add via chatbot
      const t4 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Add two Paneer Momos to my cart', sessionId: sid });
      expect(t4.status).toBe(200);
      expect(t4.body.intent).toBe('cart_add');
      expect(t4.body.cart.totalQty).toBe(2);
      expect(t4.body.cart.totalAmount).toBe(200);

      // Turn 5: Remove via chatbot
      const t5 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Remove Paneer Momos from my cart', sessionId: sid });
      expect(t5.status).toBe(200);
      expect(t5.body.intent).toBe('cart_remove');
      expect(t5.body.cart.totalQty).toBe(0);

      // Unknown dish & out of scope
      const unknown = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Add sushi pizza to my cart', sessionId: sid });
      expect(unknown.status).toBe(200);
      expect(unknown.body.response).toMatch(/could not find/i);

      const oos = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Write a poem about quantum physics', sessionId: sid });
      expect(oos.status).toBe(200);
      expect(oos.body.intent).toBe('out_of_scope');
    });
  });
});
