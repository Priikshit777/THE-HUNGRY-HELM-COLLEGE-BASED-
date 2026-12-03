require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/error');

// Route files
const authRoutes = require('./routes/auth');
const outletRoutes = require('./routes/outlets');
const orderRoutes = require('./routes/orders');
const paymentRoutes = require('./routes/payment');
const aiRoutes = require('./routes/ai');
const analyticsRoutes = require('./routes/analytics');

const app = express();

// ── Security Middleware ─────────────────────────────────────
// Helmet for secure HTTP headers
app.use(helmet({
  contentSecurityPolicy: false, // Disable for API
  crossOriginEmbedderPolicy: false
}));

// Rate limiting
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // limit each IP to 200 requests per windowMs
  message: { success: false, message: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false
});
app.use(globalLimiter);

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many login attempts, please try again later' }
});

// Data sanitization
app.use(mongoSanitize()); // Prevent MongoDB operator injection
app.use(xss()); // Prevent XSS attacks

// ── Middleware ─────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || true,
  credentials: true
}));
app.use(express.json({ limit: '10kb' })); // Limit request body size
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Serve uploaded QR images statically
// e.g. GET http://localhost:5000/uploads/qr/ik.png
const path = require('path');
app.use('/uploads', require('express').static(path.join(__dirname, 'uploads')));

// ── Routes ─────────────────────────────────────────────────
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/outlets', outletRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/cart', require('./routes/cart'));
app.use('/api/payment', paymentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/ml', require('./routes/ml'));

// Health check
app.get('/api/health', (req, res) =>
  res.json({ success: true, message: '⚓ Hungry Helm API is sailing', uptime: process.uptime() })
);

// 404
app.use((req, res) =>
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` })
);

// Global error handler
app.use(errorHandler);

// ── Start ──────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

async function startServer() {
  await connectDB();
  const { ensureMlServerRunning } = require('./services/mlService');
  ensureMlServerRunning().catch(err =>
    console.warn(`[MLService] Deferred warm-up note: ${err.message}`)
  );
  app.listen(PORT, () =>
    console.log(`\n⚓  Hungry Helm server running on http://localhost:${PORT}  [${process.env.NODE_ENV || 'development'}]\n`)
  );
}

if (require.main === module) {
  startServer();
}

module.exports = app;
