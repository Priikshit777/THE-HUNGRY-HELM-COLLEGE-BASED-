/**
 * Authentication Tests
 */

const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const User = require('../models/User');
const bcrypt = require('bcryptjs');

describe('Authentication', () => {
  let server;

  beforeAll(async () => {
    server = app.listen(0);
  });

  afterAll(async () => {
    await server.close();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  describe('POST /api/auth/register', () => {
    it('should register a new student', async () => {
      const res = await request(server)
        .post('/api/auth/register')
        .send({
          name: 'Test Student',
          email: 'test@bennett.edu.in',
          password: 'password123',
          enrollmentNo: 'E21TEST001',
          phone: '9876543210'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.role).toBe('student');
      expect(res.body.user.enrollmentNo).toBe('E21TEST001');
    });

    it('should register a new staff member', async () => {
      const res = await request(server)
        .post('/api/auth/register')
        .send({
          name: 'Test Staff',
          email: 'staff@bennett.edu.in',
          password: 'staff123',
          phone: '9876543210',
          outletId: 'ik',
          staffId: 'IK-STAFF-001',
          role: 'staff'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.user.role).toBe('staff');
      expect(res.body.user.outletId).toBe('ik');
      expect(res.body.user.staffId).toBe('IK-STAFF-001');
    });

    it('should reject registration with invalid email domain', async () => {
      const res = await request(server)
        .post('/api/auth/register')
        .send({
          name: 'Test',
          email: 'test@gmail.com',
          password: 'password123',
          role: 'student'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should reject duplicate email', async () => {
      await User.create({
        name: 'Existing',
        email: 'existing@bennett.edu.in',
        password: await bcrypt.hash('password', 12),
        role: 'student'
      });

      const res = await request(server)
        .post('/api/auth/register')
        .send({
          name: 'Test',
          email: 'existing@bennett.edu.in',
          password: 'password123'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already exists');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await User.create({
        name: 'Test Student',
        email: 'login@bennett.edu.in',
        password: await bcrypt.hash('password123', 12),
        role: 'student'
      });
    });

    it('should login valid student', async () => {
      const res = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'login@bennett.edu.in',
          password: 'password123'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.role).toBe('student');
    });

    it('should reject invalid password', async () => {
      const res = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'login@bennett.edu.in',
          password: 'wrongpassword'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should reject non-existent user', async () => {
      const res = await request(server)
        .post('/api/auth/login')
        .send({
          email: 'nonexistent@bennett.edu.in',
          password: 'password123'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/staff-login', () => {
    beforeEach(async () => {
      await User.create({
        name: 'Test Staff',
        email: 'staff@bennett.edu.in',
        password: await bcrypt.hash('staff123', 12),
        role: 'staff',
        outletId: 'ik',
        staffId: 'IK-STAFF-001'
      });
    });

    it('should login valid staff', async () => {
      const res = await request(server)
        .post('/api/auth/staff-login')
        .send({
          outletId: 'ik',
          staffId: 'IK-STAFF-001',
          password: 'staff123'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.role).toBe('staff');
      expect(res.body.user.outletId).toBe('ik');
    });

    it('should reject invalid staff credentials', async () => {
      const res = await request(server)
        .post('/api/auth/staff-login')
        .send({
          outletId: 'ik',
          staffId: 'IK-STAFF-001',
          password: 'wrongpassword'
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return user info with valid token', async () => {
      const user = await User.create({
        name: 'Test Student',
        email: 'me@bennett.edu.in',
        password: await bcrypt.hash('password123', 12),
        role: 'student'
      });

      const token = require('jsonwebtoken').sign(
        { id: user._id },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      );

      const res = await request(server)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe('me@bennett.edu.in');
    });

    it('should reject invalid token', async () => {
      const res = await request(server)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalidtoken');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should reject missing token', async () => {
      const res = await request(server)
        .get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });
});