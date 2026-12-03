/**
 * Recommendation Engine Tests
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const Outlet = require('../models/Outlet');
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const { getRecommendations, getBestValueAnalysis, applyHardConstraints } = require('../services/ai/foodRecommendationEngine');

describe('Recommendation Engine', () => {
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
      email: 'rec@bennett.edu.in',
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
            caloriesKcal: 480, proteinGrams: 28, carbohydratesGrams: 15, fatGrams: 35,
            dietaryType: 'non_vegetarian', spiceLevel: 'mild',
            tasteTags: ['savory', 'creamy', 'spicy'], foodTags: ['filling', 'high_protein'],
            allergens: ['dairy'], nutritionConfidence: 'Estimated'
          },
          {
            itemCode: 'ik2', name: 'Dal Makhani', price: 110, category: 'Mains',
            isVeg: true, inStock: true,
            caloriesKcal: 320, proteinGrams: 14, carbohydratesGrams: 35, fatGrams: 14,
            dietaryType: 'vegetarian', spiceLevel: 'mild',
            tasteTags: ['savory', 'creamy'], foodTags: ['high_protein', 'healthy'],
            allergens: ['dairy'], nutritionConfidence: 'Estimated'
          }
        ]
      },
      {
        outletId: 'ss',
        name: 'Southern Stories',
        status: 'open',
        categories: ['Dosas'],
        menu: [
          {
            itemCode: 'ss1', name: 'Masala Dosa', price: 70, category: 'Dosas',
            isVeg: true, inStock: true,
            caloriesKcal: 320, proteinGrams: 8, carbohydratesGrams: 48, fatGrams: 12,
            dietaryType: 'vegan', spiceLevel: 'medium',
            tasteTags: ['crispy', 'savory', 'spicy'], foodTags: ['healthy', 'budget_friendly'],
            allergens: [], nutritionConfidence: 'Estimated'
          },
          {
            itemCode: 'ss2', name: 'Idli', price: 45, category: 'Tiffin',
            isVeg: true, inStock: true,
            caloriesKcal: 160, proteinGrams: 6, carbohydratesGrams: 32, fatGrams: 1,
            dietaryType: 'vegan', spiceLevel: 'mild',
            tasteTags: ['savory'], foodTags: ['healthy', 'low_calorie', 'low_fat'],
            allergens: [], nutritionConfidence: 'Estimated'
          }
        ]
      }
    ]);

    const jwt = require('jsonwebtoken');
    studentToken = jwt.sign({ id: studentUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  });

  describe('applyHardConstraints', () => {
    it('should filter by budget', () => {
      const items = [
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' },
        { price: 150, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' },
        { price: 200, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' }
      ];

      const filtered = applyHardConstraints(items, { maxBudget: 100, availabilityRequired: true });
      expect(filtered.length).toBe(1);
      expect(filtered[0].price).toBe(50);
    });

    it('should filter by availability', () => {
      const items = [
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' },
        { price: 50, inStock: false, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' }
      ];

      const filtered = applyHardConstraints(items, { availabilityRequired: true });
      expect(filtered.length).toBe(1);
      expect(filtered[0].inStock).toBe(true);
    });

    it('should filter by dietary type - vegetarian', () => {
      const items = [
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' },
        { price: 50, inStock: true, dietaryType: 'non_vegetarian', allergens: [], outletId: 'ik' },
        { price: 50, inStock: true, dietaryType: 'vegan', allergens: [], outletId: 'ik' }
      ];

      const filtered = applyHardConstraints(items, { dietaryType: ['vegetarian'] });
      expect(filtered.length).toBe(2); // vegetarian and vegan
      expect(filtered.every(i => ['vegetarian', 'vegan'].includes(i.dietaryType))).toBe(true);
    });

    it('should filter by dietary type - vegan', () => {
      const items = [
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' },
        { price: 50, inStock: true, dietaryType: 'vegan', allergens: [], outletId: 'ik' }
      ];

      const filtered = applyHardConstraints(items, { dietaryType: ['vegan'] });
      expect(filtered.length).toBe(1);
      expect(filtered[0].dietaryType).toBe('vegan');
    });

    it('should exclude allergens', () => {
      const items = [
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: ['dairy'], outletId: 'ik' },
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: ['gluten'], outletId: 'ik' },
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' }
      ];

      const filtered = applyHardConstraints(items, { excludedAllergens: ['dairy'] });
      expect(filtered.length).toBe(2);
      expect(filtered.every(i => !i.allergens.includes('dairy'))).toBe(true);
    });

    it('should filter by outlet', () => {
      const items = [
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ik' },
        { price: 50, inStock: true, dietaryType: 'vegetarian', allergens: [], outletId: 'ss' }
      ];

      const filtered = applyHardConstraints(items, { outletId: 'ik' });
      expect(filtered.length).toBe(1);
      expect(filtered[0].outletId).toBe('ik');
    });
  });

  describe('POST /api/ai/recommendations', () => {
    it('should return recommendations for budget query', async () => {
      const res = await request(server)
        .post('/api/ai/recommendations')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          maxBudget: 100,
          dietaryType: ['vegetarian', 'vegan']
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.recommendations.length).toBeGreaterThan(0);
      expect(res.body.recommendations.every(r => r.price <= 100)).toBe(true);
      expect(res.body.recommendations.every(r => ['vegetarian', 'vegan'].includes(r.dietaryType))).toBe(true);
    });

    it('should return recommendations for spice preference', async () => {
      const res = await request(server)
        .post('/api/ai/recommendations')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          spiceLevel: ['medium', 'hot'],
          maxBudget: 200
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.recommendations.every(r => ['medium', 'hot'].includes(r.spiceLevel))).toBe(true);
    });

    it('should exclude allergens', async () => {
      const res = await request(server)
        .post('/api/ai/recommendations')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          excludedAllergens: ['dairy'],
          maxBudget: 200
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.recommendations.every(r => !r.allergens.includes('dairy'))).toBe(true);
    });

    it('should return explanations for recommendations', async () => {
      const res = await request(server)
        .post('/api/ai/recommendations')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          maxBudget: 100,
          dietaryType: ['vegan']
        });

      expect(res.status).toBe(200);
      expect(res.body.recommendations.length).toBeGreaterThan(0);
      expect(res.body.recommendations[0].explanation).toBeDefined();
    });
  });

  describe('POST /api/ai/best-value', () => {
    it('should find cheapest meal within budget', async () => {
      const res = await request(server)
        .post('/api/ai/best-value')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ budget: 100 });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.analysis.overall.cheapest).toBeDefined();
      expect(res.body.analysis.overall.cheapest.price).toBeLessThanOrEqual(100);
    });

    it('should find highest protein within budget', async () => {
      const res = await request(server)
        .post('/api/ai/best-value')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ budget: 150 });

      expect(res.status).toBe(200);
      expect(res.body.analysis.overall.highestProtein).toBeDefined();
      expect(res.body.analysis.overall.highestProtein.protein).toBeGreaterThan(0);
    });

    it('should find lowest calorie within budget', async () => {
      const res = await request(server)
        .post('/api/ai/best-value')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ budget: 100 });

      expect(res.status).toBe(200);
      expect(res.body.analysis.overall.lowestCalorie).toBeDefined();
      expect(res.body.analysis.overall.lowestCalorie.calories).toBeGreaterThan(0);
    });

    it('should return meal combinations', async () => {
      const res = await request(server)
        .post('/api/ai/best-value')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ budget: 200 });

      expect(res.status).toBe(200);
      expect(res.body.analysis.combinations).toBeDefined();
      expect(Array.isArray(res.body.analysis.combinations)).toBe(true);
    });

    it('should reject invalid budget', async () => {
      const res = await request(server)
        .post('/api/ai/best-value')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ budget: -10 });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Direct engine functions', () => {
    it('getRecommendations should return ranked results', async () => {
      const result = await getRecommendations({
        maxBudget: 200,
        dietaryType: ['vegetarian', 'vegan'],
        minProtein: 10
      });

      expect(result.recommendations.length).toBeGreaterThan(0);
      expect(result.recommendations[0].matchScore).toBeDefined();
      expect(result.recommendations[0].explanation).toBeDefined();
    });

    it('getBestValueAnalysis should analyze all outlets', async () => {
      const analysis = await getBestValueAnalysis(150);

      expect(analysis.overall.cheapest).toBeDefined();
      expect(analysis.overall.highestProtein).toBeDefined();
      expect(analysis.overall.lowestCalorie).toBeDefined();
      expect(analysis.overall.bestProteinPerRupee).toBeDefined();
      expect(analysis.outlets.length).toBe(2);
    });
  });
});