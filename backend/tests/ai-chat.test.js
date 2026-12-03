/**
 * AI Chat & Conversation Tests
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const Outlet = require('../models/Outlet');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const { processMessage, clearSession, keywordBasedExtraction } = require('../services/ai/conversationManager');
const { aiProvider } = require('../services/ai/aiProvider');

describe('AI Chat & Conversation', () => {
  let server;
  let studentToken;

  beforeAll(async () => {
    server = app.listen(0);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    await Outlet.deleteMany({});
    await User.deleteMany({});

    const studentUser = await User.create({
      name: 'Test Student',
      email: 'ai@bennett.edu.in',
      password: await bcrypt.hash('password123', 12),
      role: 'student'
    });

    await Outlet.insertMany([
      {
        outletId: 'ik',
        name: 'Infinity Kitchens',
        status: 'open',
        categories: ['Mains'],
        menu: [
          {
            itemCode: 'ik1', name: 'Butter Chicken', price: 150, category: 'Mains',
            isVeg: false, inStock: true,
            caloriesKcal: 480, proteinGrams: 28, dietaryType: 'non_vegetarian',
            spiceLevel: 'mild', tasteTags: ['savory', 'creamy', 'spicy'],
            foodTags: ['filling', 'high_protein'], allergens: ['dairy'],
            nutritionConfidence: 'Estimated'
          }
        ]
      }
    ]);

    const jwt = require('jsonwebtoken');
    studentToken = jwt.sign({ id: studentUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  });

  describe('POST /api/ai/chat', () => {
    it('should respond to basic food query', async () => {
      const res = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'I want something spicy' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.response).toBeDefined();
      expect(res.body.sessionId).toBeDefined();
      expect(res.body.preferences).toBeDefined();
    });

    it('should maintain conversation context', async () => {
      // First message
      const res1 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'I want something spicy' });

      const sessionId = res1.body.sessionId;

      // Second message refining previous
      const res2 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          message: 'Anything cheaper?',
          sessionId
        });

      expect(res2.status).toBe(200);
      expect(res2.body.success).toBe(true);
      // Should understand context of "spicy" + "cheaper"
    });

    it('should extract dietary preference', async () => {
      const res = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'I want vegetarian food' });

      expect(res.status).toBe(200);
      expect(res.body.preferences.dietaryType).toEqual(expect.arrayContaining(['vegetarian', 'vegan']));
    });

    it('should extract budget constraint', async () => {
      const res = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Something under 100 rupees' });

      expect(res.status).toBe(200);
      expect(res.body.preferences.maxBudget).toBeLessThanOrEqual(100);
    });

    it('should extract allergen exclusion', async () => {
      const res = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'No peanuts please' });

      expect(res.status).toBe(200);
      expect(res.body.preferences.excludedAllergens).toContain('peanuts');
    });

    it('should reject empty message', async () => {
      const res = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: '' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should reject too long message', async () => {
      const res = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'a'.repeat(1001) });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/ai/chat/clear', () => {
    it('should clear conversation session', async () => {
      const res1 = await request(server)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ message: 'Hello' });

      const res2 = await request(server)
        .post('/api/ai/chat/clear')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ sessionId: res1.body.sessionId });

      expect(res2.status).toBe(200);
      expect(res2.body.success).toBe(true);
    });
  });

  describe('GET /api/ai/suggested-prompts', () => {
    it('should return suggested prompts', async () => {
      const res = await request(server)
        .get('/api/ai/suggested-prompts')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.prompts.length).toBeGreaterThan(0);
      expect(res.body.prompts[0].text).toBeDefined();
      expect(res.body.prompts[0].category).toBeDefined();
    });
  });

  describe('GET /api/ai/provider', () => {
    it('should return provider info', async () => {
      const res = await request(server)
        .get('/api/ai/provider')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.provider.provider).toBeDefined();
      expect(res.body.provider.model).toBeDefined();
    });
  });
});

describe('Rule-based Fallback', () => {
  it('should extract preferences from keywords', () => {
    const prefs = keywordBasedExtraction('spicy food under 100', {});

    expect(prefs.maxBudget).toBe(100);
    expect(prefs.spiceLevel).toEqual(['medium', 'hot', 'extra_hot']);
  });

  it('should extract vegetarian preference', () => {
    const prefs = keywordBasedExtraction('vegetarian options', {});

    expect(prefs.dietaryType).toEqual(['vegetarian', 'vegan']);
  });

  it('should extract vegan preference', () => {
    const prefs = keywordBasedExtraction('vegan food', {});

    expect(prefs.dietaryType).toEqual(['vegan']);
  });

  it('should extract non-veg preference', () => {
    const prefs = keywordBasedExtraction('chicken biryani', {});

    expect(prefs.dietaryType).toEqual(['non_vegetarian']);
  });

  it('should extract allergen exclusion', () => {
    const prefs = keywordBasedExtraction('no dairy', {});

    expect(prefs.excludedAllergens).toContain('dairy');
  });

  it('should extract high protein preference', () => {
    const prefs = keywordBasedExtraction('high protein meal', {});

    expect(prefs.foodTags).toContain('high_protein');
    expect(prefs.minProtein).toBe(15);
  });

  it('should extract low calorie preference', () => {
    const prefs = keywordBasedExtraction('low calorie', {});

    expect(prefs.foodTags).toContain('low_calorie');
    expect(prefs.maxCalories).toBe(350);
  });

  it('should accumulate preferences', () => {
    let prefs = {};
    prefs = keywordBasedExtraction('spicy food', prefs);
    prefs = keywordBasedExtraction('under 150', prefs);
    prefs = keywordBasedExtraction('vegetarian', prefs);

    expect(prefs.maxBudget).toBe(150);
    expect(prefs.spiceLevel).toEqual(['medium', 'hot', 'extra_hot']);
    expect(prefs.dietaryType).toEqual(['vegetarian', 'vegan']);
  });
});

describe('AI Provider', () => {
  it('should fallback to rule-based when no API key', async () => {
    const originalKey = process.env.AI_API_KEY;
    process.env.AI_API_KEY = '';
    process.env.AI_PROVIDER = 'openai';

    // Re-initialize
    const { aiProvider: newProvider } = require('../services/ai/aiProvider');
    await newProvider.initialize();

    expect(newProvider.isRealProvider()).toBe(false);

    process.env.AI_API_KEY = originalKey;
  });

  it('should return fallback response', async () => {
    const response = await aiProvider.chatCompletion([
      { role: 'user', content: 'test message' }
    ]);

    expect(response).toContain('Rule-based Assistant');
    expect(response).toContain('test message');
  });
});