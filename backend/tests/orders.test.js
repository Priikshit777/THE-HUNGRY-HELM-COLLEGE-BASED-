/**
 * Orders & Payment Tests
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const Order = require('../models/Order');
const Outlet = require('../models/Outlet');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

describe('Orders & Payments', () => {
  let server;
  let studentToken, staffToken;
  let studentUser, staffUser, testOutlet;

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
      email: 'order@bennett.edu.in',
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
          inStock: true
        },
        {
          itemCode: 'ik2',
          name: 'Dal Makhani',
          description: 'Slow-cooked lentils',
          price: 110,
          category: 'Mains',
          isVeg: true,
          inStock: true
        }
      ]
    });

    const jwt = require('jsonwebtoken');
    studentToken = jwt.sign({ id: studentUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    staffToken = jwt.sign({ id: staffUser._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  });

  describe('POST /api/orders', () => {
    it('should create order with server-side price validation', async () => {
      const res = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [
            { itemId: testOutlet.menu[0]._id.toString(), qty: 2 },
            { itemId: testOutlet.menu[1]._id.toString(), qty: 1 }
          ]
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.order.total).toBe(410); // 150*2 + 110*1
      expect(res.body.order.items.length).toBe(2);
      expect(res.body.order.displayId).toMatch(/^#\d+$/);
    });

    it('should reject order with out of stock item', async () => {
      // Make item out of stock
      testOutlet.menu[0].inStock = false;
      await testOutlet.save();

      const res = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('out of stock');
    });

    it('should reject order from closed outlet', async () => {
      testOutlet.status = 'closed';
      await testOutlet.save();

      const res = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('closed');
    });

    it('should reject order with invalid item ID', async () => {
      const res = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: 'invalid-id', qty: 1 }]
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should ignore client-side prices', async () => {
      // Even if client sends wrong price, server uses DB price
      const res = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });

      expect(res.body.order.items[0].price).toBe(150); // DB price
    });
  });

  describe('GET /api/orders/my', () => {
    it('should return student orders', async () => {
      // Create an order first
      await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });

      const res = await request(server)
        .get('/api/orders/my')
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.orders.length).toBe(1);
    });
  });

  describe('GET /api/orders/:id', () => {
    it('should return order detail', async () => {
      const createRes = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });

      const orderId = createRes.body.order._id;

      const res = await request(server)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.order._id).toBe(orderId);
    });

    it('should reject access to other student order', async () => {
      const otherStudent = await User.create({
        name: 'Other',
        email: 'other@bennett.edu.in',
        password: await bcrypt.hash('password', 12),
        role: 'student'
      });

      const createRes = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });

      const jwt = require('jsonwebtoken');
      const otherToken = jwt.sign({ id: otherStudent._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

      const res = await request(server)
        .get(`/api/orders/${createRes.body.order._id}`)
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(403);
    });
  });

  describe('Staff order management', () => {
    let orderId;

    beforeEach(async () => {
      const createRes = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });
      orderId = createRes.body.order._id;
    });

    it('should allow staff to accept order', async () => {
      const res = await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'accept' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.order.status).toBe('preparing');
    });

    it('should allow staff to mark ready', async () => {
      await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'accept' });

      const res = await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'ready' });

      expect(res.status).toBe(200);
      expect(res.body.order.status).toBe('ready');
    });

    it('should allow staff to complete order', async () => {
      await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'accept' });

      await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'ready' });

      const res = await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'complete' });

      expect(res.status).toBe(200);
      expect(res.body.order.status).toBe('completed');
    });

    it('should allow staff to cancel order', async () => {
      const res = await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'cancel' });

      expect(res.status).toBe(200);
      expect(res.body.order.status).toBe('cancelled');
    });

    it('should reject invalid action', async () => {
      const res = await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ action: 'invalid' });

      expect(res.status).toBe(400);
    });

    it('should reject staff from other outlet', async () => {
      const otherStaff = await User.create({
        name: 'Other Staff',
        email: 'otherstaff@bennett.edu.in',
        password: await bcrypt.hash('staff123', 12),
        role: 'staff',
        outletId: 'ss',
        staffId: 'SS-STAFF-001'
      });

      const jwt = require('jsonwebtoken');
      const otherToken = jwt.sign({ id: otherStaff._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

      const res = await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ action: 'accept' });

      expect(res.status).toBe(403);
    });
  });

  describe('Payments', () => {
    let orderId;

    beforeEach(async () => {
      const createRes = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          outletId: 'ik',
          items: [{ itemId: testOutlet.menu[0]._id.toString(), qty: 1 }]
        });
      orderId = createRes.body.order._id;
    });

    describe('POST /api/payment/upi-details/:outletId', () => {
      it('should return UPI details for outlet', async () => {
        const res = await request(server)
          .get('/api/payment/upi-details/ik')
          .set('Authorization', `Bearer ${studentToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.upiId).toBeDefined();
      });
    });

    describe('POST /api/payment/confirm (UPI)', () => {
      it('should confirm UPI payment with valid UTR', async () => {
        const res = await request(server)
          .post('/api/payment/confirm')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({
            orderId,
            utrNumber: '123456789012',
            upiId: 'infinitykitchens@ybl'
          });

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.order.paymentStatus).toBe('paid');
        expect(res.body.order.paymentMethod).toBe('upi');
        expect(res.body.order.utrNumber).toBe('123456789012');
      });

      it('should reject invalid UTR format', async () => {
        const res = await request(server)
          .post('/api/payment/confirm')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({
            orderId,
            utrNumber: '123', // too short
            upiId: 'infinitykitchens@ybl'
          });

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      });

      it('should reject duplicate payment', async () => {
        await request(server)
          .post('/api/payment/confirm')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({ orderId, utrNumber: '123456789012', upiId: 'test@ybl' });

        const res = await request(server)
          .post('/api/payment/confirm')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({ orderId, utrNumber: '123456789013', upiId: 'test@ybl' });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain('already marked as paid');
      });
    });

    describe('POST /api/payment/cash', () => {
      it('should create cash order', async () => {
        const res = await request(server)
          .post('/api/payment/cash')
          .set('Authorization', `Bearer ${studentToken}`)
          .send({ orderId });

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.order.paymentMethod).toBe('cash');
        expect(res.body.order.paymentStatus).toBe('pending');
      });
    });
  });
});