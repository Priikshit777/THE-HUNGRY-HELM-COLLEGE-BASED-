const router = require('express').Router();
const { protect, authorize } = require('../middleware/auth');
const {
  getUserCart,
  addItemToCart,
  updateCartItemQty,
  clearUserCart
} = require('../services/cartService');

// GET /api/cart — Get authenticated student's persisted cart
router.get('/', protect, authorize('student'), async (req, res, next) => {
  try {
    const cart = await getUserCart(req.user._id);
    res.json({ success: true, cart });
  } catch (err) {
    next(err);
  }
});

// POST /api/cart/add — Add item (supports _id, itemCode, or name; enforces single-outlet conflict check)
router.post('/add', protect, authorize('student'), async (req, res, next) => {
  try {
    const { itemId, outletId, qty = 1, replaceCart = false } = req.body;
    if (!itemId) {
      return res.status(400).json({ success: false, message: 'itemId is required' });
    }
    const result = await addItemToCart(req.user._id, { itemId, outletId, qty, replaceCart });
    if (result.conflict) {
      return res.status(409).json({ success: false, ...result });
    }
    res.json({ success: true, cart: result.cart });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/cart/item — Update quantity or remove if qty <= 0
router.patch('/item', protect, authorize('student'), async (req, res, next) => {
  try {
    const { itemId, qty } = req.body;
    if (!itemId || qty === undefined) {
      return res.status(400).json({ success: false, message: 'itemId and qty are required' });
    }
    const cart = await updateCartItemQty(req.user._id, itemId, qty);
    res.json({ success: true, cart });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/cart/item/:itemId — Remove an item from cart
router.delete('/item/:itemId', protect, authorize('student'), async (req, res, next) => {
  try {
    const cart = await updateCartItemQty(req.user._id, decodeURIComponent(req.params.itemId), 0);
    res.json({ success: true, cart });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/cart — Clear entire cart
router.delete('/', protect, authorize('student'), async (req, res, next) => {
  try {
    const cart = await clearUserCart(req.user._id);
    res.json({ success: true, cart });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
