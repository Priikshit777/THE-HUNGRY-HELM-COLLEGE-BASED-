/**
 * Analytics & Nutrition Summary Tests
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const Order = require('../models/Order');
const Outlet = require('../models/Outlet');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

describe('Analytics & Nutrition Summary', () => {
  let server;
  let studentToken;
  let studentUser, testOutlet;

  beforeAll(async () => {
    server = app.listen(0);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    await Order.deleteMany({});
    await Outlet.deleteMany({});
    await User.deleteMany({});

    studentUser = await User.create({
      name: 'Test Student',
      email: 'analytics@bennett.edu.in',
      password: await bcrypt.hash('password123', 12),
      role: 'student'
    });

    testOutlet = await Outlet.create({
      outletId: 'ik',
      name: 'Infinity Kitchens',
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
          carbohydratesGrams: 15,
          fatGrams: 35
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
          carbohydratesGrams: 35,
          fatGrams: 14
        }
      ]
    });

    const jwt = require('jsonwebtoken');
    studentToken = jwt.sign({ id: studentUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  });

  describe('GET /api/analytics/nutrition/summary', () => {
    beforeEach(async () => {
      // Create test orders with nutrition data
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      await Order.insertMany([
        {
          student: studentUser._id,
          studentName: 'Test Student',
          studentEmail: 'analytics@bennett.edu.in',
          outletId: 'ik',
          outletName: 'Infinity Kitchens',
          items: [
            {
              name: 'Butter Chicken',
              price: 150,
              qty: 1,
              isVeg: false,
              caloriesKcal: 480,
              proteinGrams: 28,
              carbohydratesGrams: 15,
              fatGrams: 35
            }
          ],
          total: 150,
          paymentStatus: 'paid',
          paymentMethod: 'cash',
          createdAt: now
        },
        {
          student: studentUser._id,
          studentName: 'Test Student',
          studentEmail: 'analytics@bennett.edu.in',
          outletId: 'ik',
          outletName: 'Infinity Kitchens',
          items: [
            {
              name: 'Dal Makhani',
              price: 110,
              qty: 2,
              isVeg: true,
              caloriesKcal: 320,
              proteinGrams: 14,
              carbohydratesGrams: 35,
              fatGrams: 14
            }
          ],
          total: 220,
          paymentStatus: 'paid',
          paymentMethod: 'upi',
          createdAt: yesterday
        }
      ]);
    });

    it('should return nutrition summary for today', async () => {
      const res = await request(server)
        .get('/api/analytics/nutrition/summary?period=today')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.summary.totalCalories).toBe(480); // Only today's order
      expect(res.body.summary.totalProtein).toBe(28);
      expect(res.body.summary.totalOrders).toBe(1);
    });

    it('should return nutrition summary for week', async () => {
      const res = await request(server)
        .get('/api/analytics/nutrition/summary?period=week')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      // Both orders in the past week
      expect(res.body.summary.totalCalories).toBe(480 + 320 * 2); // 480 + 640 = 1120
      expect(res.body.summary.totalProtein).toBe(28 + 14 * 2); // 56
      expect(res.body.summary.totalOrders).toBe(2);
    });

    it('should track most ordered food', async () => {
      const res = await request(server)
        .get('/api/analytics/nutrition/summary?period=week')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.body.summary.mostOrderedFood).toBe('Dal Makhani'); // Ordered 2 times
    });

    it('should track favorite outlet', async () => {
      const res = await request(server)
        .get('/api/analytics/nutrition/summary?period=week')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.body.summary.favoriteOutlet).toBe('Infinity Kitchens');
    });

    it('should include order history with nutrition', async () => {
      const res = await request(server)
        .get('/api/analytics/nutrition/summary?period=week')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.body.summary.orderHistory.length).toBe(2);
      expect(res.body.summary.orderHistory[0].items[0].caloriesKcal).toBeDefined();
      expect(res.body.summary.orderHistory[0].items[0].proteinGrams).toBeDefined();
    });

    it('should return zero summary for no orders', async () => {
      await Order.deleteMany({});

      const res = await request(server)
        .get('/api/analytics/nutrition/summary?period=today')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.summary.totalCalories).toBe(0);
      expect(res.body.summary.totalOrders).toBe(0);
    });
  });

  describe('GET /api/analytics/nutrition/order/:id', () => {
    it('should return detailed nutrition for specific order', async () => {
      const order = await Order.create({
        student: studentUser._id,
        studentName: 'Test Student',
        studentEmail: 'analytics@bennett.edu.in',
        outletId: 'ik',
        outletName: 'Infinity Kitchens',
        items: [
          {
            name: 'Butter Chicken',
            price: 150,
            qty: 1,
            isVeg: false,
            caloriesKcal: 480,
            proteinGrams: 28,
            carbohydratesGrams: 15,
            fatGrams: 35
          },
          {
            name: 'Dal Makhani',
            price: 110,
            qty: 2,
            isVeg: true,
            caloriesKcal: 320,
            proteinGrams: 14,
            carbohydratesGrams: 35,
            fatGrams: 14
          }
        ],
        total: 370,
        paymentStatus: 'paid'
      });

      const res = await request(server)
        .get(`/api/analytics/nutrition/order/${order._id}`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.nutrition.items.length).toBe(2);
      expect(res.body.nutrition.totals.calories).toBe(480 + 320 * 2); // 1120
      expect(res.body.nutrition.totals.protein).toBe(28 + 14 * 2); // 56
    });

    it('should reject access to other student order', async () => {
      const otherStudent = await User.create({
        name: 'Other',
        email: 'other@bennett.edu.in',
        password: await bcrypt.hash('password', 12),
        role: 'student'
      });

      const order = await Order.create({
        student: otherStudent._id,
        studentName: 'Other',
        studentEmail: 'other@bennett.edu.in',
        outletId: 'ik',
        outletName: 'Infinity Kitchens',
        items: [{ name: 'Test', price: 100, qty: 1 }],
        total: 100
      });

      const res = await request(server)
        .get(`/api/analytics/nutrition/order/${order._id}`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(403);
    });
  });
});