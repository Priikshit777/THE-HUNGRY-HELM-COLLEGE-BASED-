/**
 * Persistent Cart Service (MongoDB-backed via User.cart)
 * Handles single-outlet cart consistency, lookup by _id / itemCode / name,
 * multi-outlet conflict detection, and real-time subtotals.
 */

const User = require('../models/User');
const Outlet = require('../models/Outlet');

function formatCart(cartDoc) {
  const items = (cartDoc && Array.isArray(cartDoc.items)) ? cartDoc.items : [];
  const totalQty = items.reduce((s, i) => s + i.qty, 0);
  const totalAmount = items.reduce((s, i) => s + i.price * i.qty, 0);
  return {
    outletId: items.length > 0 ? (cartDoc.outletId || null) : null,
    outletName: items.length > 0 ? (cartDoc.outletName || null) : null,
    items: items.map(i => ({
      menuItemId: String(i.menuItemId),
      itemCode: i.itemCode || null,
      name: i.name,
      price: i.price,
      qty: i.qty,
      isVeg: i.isVeg
    })),
    totalQty,
    totalAmount
  };
}

async function getUserCart(userId) {
  const user = await User.findById(userId).lean();
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  return formatCart(user.cart);
}

async function resolveMenuItem(itemRef, outletId = null) {
  const query = outletId ? { outletId } : { status: { $ne: 'closed' } };
  const outlets = await Outlet.find(query).lean();
  const refStr = String(itemRef || '').trim();
  const refLower = refStr.toLowerCase();

  for (const outlet of outlets) {
    const exact = (outlet.menu || []).find(m =>
      String(m._id) === refStr ||
      (m.itemCode && m.itemCode.toLowerCase() === refLower) ||
      m.name.toLowerCase() === refLower
    );
    if (exact) return { outlet, item: exact };
  }

  for (const outlet of outlets) {
    const partial = (outlet.menu || []).find(m =>
      m.name.toLowerCase().includes(refLower) || refLower.includes(m.name.toLowerCase())
    );
    if (partial) return { outlet, item: partial };
  }
  return null;
}

async function addItemToCart(userId, { itemId, outletId = null, qty = 1, replaceCart = false }) {
  const addQty = Math.max(1, Math.min(20, parseInt(qty, 10) || 1));
  const resolved = await resolveMenuItem(itemId, outletId);
  if (!resolved) {
    throw Object.assign(new Error(`Menu item "${itemId}" not found`), { statusCode: 404 });
  }

  const { outlet, item } = resolved;
  if (outlet.status === 'closed') {
    throw Object.assign(new Error(`${outlet.name} is currently closed`), { statusCode: 400 });
  }
  if (!item.inStock) {
    throw Object.assign(new Error(`${item.name} is currently out of stock`), { statusCode: 400 });
  }

  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });

  const existingItems = user.cart?.items || [];
  const existingOutletId = user.cart?.outletId;

  if (existingItems.length > 0 && existingOutletId && existingOutletId !== outlet.outletId) {
    if (!replaceCart) {
      return {
        conflict: true,
        currentOutletId: existingOutletId,
        currentOutletName: user.cart.outletName || existingOutletId,
        requestedOutletId: outlet.outletId,
        requestedOutletName: outlet.name,
        requestedItem: {
          menuItemId: String(item._id),
          itemCode: item.itemCode,
          name: item.name,
          price: item.price,
          qty: addQty
        },
        message: `Your cart has items from ${user.cart.outletName || existingOutletId}. Replace cart with items from ${outlet.name}?`,
        cart: formatCart(user.cart)
      };
    }
    // Replace cart explicitly confirmed
    user.cart = { outletId: outlet.outletId, outletName: outlet.name, items: [] };
  }

  if (!user.cart || !user.cart.outletId || existingItems.length === 0) {
    user.cart = { outletId: outlet.outletId, outletName: outlet.name, items: [] };
  }

  const existingIdx = user.cart.items.findIndex(
    ci => String(ci.menuItemId) === String(item._id)
  );
  if (existingIdx >= 0) {
    user.cart.items[existingIdx].qty += addQty;
  } else {
    user.cart.items.push({
      menuItemId: item._id,
      itemCode: item.itemCode || null,
      name: item.name,
      price: item.price,
      qty: addQty,
      isVeg: item.isVeg
    });
  }

  await user.save();
  return { conflict: false, addedItem: item, outlet, qtyAdded: addQty, cart: formatCart(user.cart) };
}

async function updateCartItemQty(userId, itemRef, qty) {
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });

  if (!user.cart || !Array.isArray(user.cart.items)) {
    return formatCart(null);
  }

  const refStr = String(itemRef || '').trim();
  const refLower = refStr.toLowerCase();
  const idx = user.cart.items.findIndex(
    ci =>
      String(ci.menuItemId) === refStr ||
      (ci.itemCode && ci.itemCode.toLowerCase() === refLower) ||
      ci.name.toLowerCase() === refLower ||
      ci.name.toLowerCase().includes(refLower)
  );

  if (idx === -1) {
    throw Object.assign(new Error(`Item "${itemRef}" is not in your cart`), { statusCode: 404 });
  }

  const nextQty = parseInt(qty, 10);
  if (Number.isNaN(nextQty) || nextQty <= 0) {
    user.cart.items.splice(idx, 1);
  } else {
    user.cart.items[idx].qty = Math.min(20, nextQty);
  }

  if (user.cart.items.length === 0) {
    user.cart.outletId = null;
    user.cart.outletName = null;
  }

  await user.save();
  return formatCart(user.cart);
}

async function clearUserCart(userId) {
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
  user.cart = { outletId: null, outletName: null, items: [] };
  await user.save();
  return formatCart(user.cart);
}

module.exports = {
  getUserCart,
  addItemToCart,
  updateCartItemQty,
  clearUserCart,
  resolveMenuItem,
  formatCart
};
