// ═══════════════════════════════════════════════════════════
//  THE HUNGRY HELM — script.js  (backend-connected version)
// ═══════════════════════════════════════════════════════════

const API = (window.location.protocol.startsWith('http') && window.location.port === '5001')
  ? `${window.location.origin}/api`
  : 'http://localhost:5001/api';

// Chart positions are visual only — kept hardcoded
const PORT_POSITIONS = {
  ik: { left: '20%', top: '35%' },
  hc: { left: '52%', top: '28%' },
  ss: { left: '30%', top: '72%' },
  sn: { left: '70%', top: '68%' },
  hs: { left: '76%', top: '38%' }
};

// ── Runtime state ──────────────────────────────────────────
let OUTLETS = [];
let currentUser = null, currentStaff = null, authToken = null;
let selectedOutletId = null, drawerCat = 'All', drawerCart = {};
let cart = {}, cartOutletId = null;
let currentOrderId = null; // mongo _id of last placed order (for payment)

// ── Food Discovery & AI Chat State ─────────────────────────
let discoverFilters = {
  taste: [],
  nutrition: [],
  dietary: [],
  budget: null,
  outlet: null
};
let allMenuItems = []; // flattened menu items for discovery
let aiChatSessionId = null;
let aiChatHistory = [];
let nutritionPeriod = 'today';

const vars = { '--teal': '#1a5f5a', '--teal2': '#2a7f78' };

// ═══════════════ API HELPER ═══════════════
async function api(method, path, body = null) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
    }
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || 'Something went wrong');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// Map DB outlet format → UI format (preserves _id and itemCode cleanly)
function mapOutlet(o) {
  return {
    id: o.outletId,
    name: o.name,
    icon: o.icon,
    cuisine: o.cuisine,
    wait: o.waitTime,
    status: o.status,
    color: o.color,
    dotColor: o.dotColor,
    upiId: o.upiId,
    upiName: o.upiName,
    upiQrUrl: o.upiQrUrl,
    pos: PORT_POSITIONS[o.outletId] || { left: '50%', top: '50%' },
    cats: ['All', ...(o.categories || [])],
    items: (o.menu || []).map(i => ({
      id: String(i._id),
      _id: String(i._id),
      itemCode: i.itemCode || null,
      n: i.name,
      d: i.description,
      p: i.price,
      c: i.category,
      v: i.isVeg,
      stock: i.inStock,
      preparationTime: i.preparationTime,
      ingredients: i.ingredients,
      ingredientDescriptions: i.ingredientDescriptions,
      caloriesKcal: i.caloriesKcal,
      proteinGrams: i.proteinGrams,
      carbohydratesGrams: i.carbohydratesGrams,
      fatGrams: i.fatGrams,
      servingSizeGrams: i.servingSizeGrams,
      fiberGrams: i.fiberGrams,
      sugarGrams: i.sugarGrams,
      sodiumMg: i.sodiumMg,
      dietaryType: i.dietaryType,
      spiceLevel: i.spiceLevel,
      sweetnessLevel: i.sweetnessLevel,
      tasteTags: i.tasteTags,
      foodTags: i.foodTags,
      allergens: i.allergens,
      nutritionSource: i.nutritionSource,
      nutritionVerified: i.nutritionVerified,
      nutritionLastUpdated: i.nutritionLastUpdated,
      nutritionConfidence: i.nutritionConfidence
    }))
  };
}

// ═══════════════ NAVIGATION ═══════════════
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(page + 'Page')?.classList.add('active');
  window.scrollTo(0, 0);
}

// ═══════════════ LOGIN ═══════════════
function switchLoginTab(type) {
  document.querySelectorAll('.ltab').forEach((el, i) =>
    el.classList.toggle('on', (i === 0 && type === 'student') || (i === 1 && type === 'staff'))
  );
  document.getElementById('studentForm').style.display = type === 'student' ? 'flex' : 'none';
  document.getElementById('studentRegForm').style.display = type === 'studentReg' ? 'flex' : 'none';
  document.getElementById('staffForm').style.display = type === 'staff' ? 'flex' : 'none';
  document.getElementById('staffRegForm').style.display = type === 'staffReg' ? 'flex' : 'none';
}

async function hydrateStudentDashboard(welcomeMsg = null) {
  const outletData = await api('GET', '/outlets');
  OUTLETS = outletData.outlets.map(mapOutlet);
  buildAllMenuItems();

  document.getElementById('heroName').textContent = currentUser.name.split(' ')[0] + '.';
  const day = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const openCount = OUTLETS.filter(o => o.status !== 'closed').length;
  document.getElementById('heroDate').textContent = `${day} · ${openCount} ports open`;
  document.getElementById('tbRight').innerHTML = `
    <button class="tb-btn" onclick="openGlobalCart()" id="tbCartBtn">🛒 Cart (<span id="tbCartCount">0</span>)</button>
    <button class="tb-btn" onclick="navigate('orders')">My Orders</button>
    <div class="tb-avatar" title="${escapeHtml(currentUser.name)}">${escapeHtml(currentUser.initials)}</div>
    <button class="tb-btn" onclick="logout()">Sign Out</button>`;

  await loadServerCart();
  renderChartPorts();
  await renderHomeOrders();
  navigate('home');
  addNutritionSummaryButton();
  if (welcomeMsg) toast(welcomeMsg);
}

function saveStudentSession() {
  try {
    if (authToken && currentUser) {
      localStorage.setItem('hh_student_auth', JSON.stringify({ authToken, currentUser }));
    }
  } catch (e) { /* ignore storage errors */ }
}

async function restoreStudentSession() {
  try {
    const raw = localStorage.getItem('hh_student_auth');
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved?.authToken || !saved?.currentUser) return;
    authToken = saved.authToken;
    const me = await api('GET', '/auth/me');
    if (me?.user?.role === 'student') {
      currentUser = {
        id: me.user._id || me.user.id,
        name: me.user.name,
        email: me.user.email,
        initials: me.user.name.split(' ').map(w => w[0].toUpperCase()).join('').slice(0, 2)
      };
      saveStudentSession();
      await hydrateStudentDashboard();
    }
  } catch (err) {
    authToken = null;
    currentUser = null;
    localStorage.removeItem('hh_student_auth');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  restoreStudentSession();
  const chatInput = document.getElementById('aiChatInput');
  if (chatInput) {
    chatInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendAIMessage();
      }
    });
  }
});

async function loginStudent() {
  const email = document.getElementById('sEmail').value.trim();
  const password = document.getElementById('sPass').value;

  if (!email.includes('@bennett.edu.in')) {
    toast('Please use your @bennett.edu.in email'); return;
  }
  try {
    const data = await api('POST', '/auth/login', { email, password });
    authToken = data.token;
    currentUser = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      initials: data.user.name.split(' ').map(w => w[0].toUpperCase()).join('').slice(0, 2)
    };
    saveStudentSession();
    await hydrateStudentDashboard(`Welcome aboard, ${currentUser.name.split(' ')[0]}! 🧭`);
  } catch (err) { toast(err.message); }
}

async function loginStaff() {
  const outletId = document.getElementById('staffOutletSel').value;
  const staffId = document.getElementById('staffId').value.trim();
  const password = document.getElementById('staffPass').value;
  try {
    const data = await api('POST', '/auth/staff-login', { outletId, staffId, password });
    authToken = data.token;
    currentStaff = { outletId: data.user.outletId };

    // Load this outlet's data
    const outletData = await api('GET', `/outlets/${outletId}`);
    const outlet = mapOutlet(outletData.outlet);
    OUTLETS = [outlet];
    currentStaff.outlet = outlet;

    document.getElementById('sbTitle').textContent = outlet.name;
    document.getElementById('tbRight').innerHTML = `
      <span class="tb-pill tp-staff">${outlet.name.split(' ').map(w => w[0]).join('')} STAFF</span>
      <div class="tb-avatar staff">${outlet.name.split(' ').slice(0, 2).map(w => w[0]).join('')}</div>
      <button class="tb-btn" onclick="logout()">Sign Out</button>`;

    await renderStaffOrders();
    renderStaffMenu();
    navigate('staff');
    toast(`Staff portal — ${outlet.name}`);
  } catch (err) { toast(err.message); }
}

// ═══════════════ REGISTRATION ═══════════════
async function registerStudent() {
  const name = document.getElementById('regSName').value.trim();
  const email = document.getElementById('regSEmail').value.trim();
  const enrollmentNo = document.getElementById('regSEnrollment').value.trim();
  const phone = document.getElementById('regSPhone').value.trim();
  const password = document.getElementById('regSPass').value;
  const password2 = document.getElementById('regSPass2').value;

  if (!name || !email || !password || !phone) {
    toast('Please fill all required fields'); return;
  }
  if (!email.includes('@bennett.edu.in')) {
    toast('Please use your @bennett.edu.in email'); return;
  }
  if (phone.length !== 10 || isNaN(phone)) {
    toast('Please enter a valid 10-digit phone number'); return;
  }
  if (password !== password2) {
    toast('Passwords do not match'); return;
  }
  if (password.length < 6) {
    toast('Password must be at least 6 characters'); return;
  }

  try {
    const data = await api('POST', '/auth/register', { name, email, password, enrollmentNo, phone });
    authToken = data.token;
    currentUser = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      initials: data.user.name.split(' ').map(w => w[0].toUpperCase()).join('').slice(0, 2)
    };

    saveStudentSession();
    await hydrateStudentDashboard(`Welcome aboard, ${currentUser.name.split(' ')[0]}! 🧭 Your account has been created successfully.`);
  } catch (err) { toast(err.message); }
}

async function registerStaff() {
  const name = document.getElementById('regStaffName').value.trim();
  const email = document.getElementById('regStaffEmail').value.trim();
  const outletId = document.getElementById('regStaffOutletSel').value;
  const staffId = document.getElementById('regStaffId').value.trim();
  const phone = document.getElementById('regStaffPhone').value.trim();
  const password = document.getElementById('regStaffPass').value;
  const password2 = document.getElementById('regStaffPass2').value;

  if (!name || !email || !staffId || !password || !phone) {
    toast('Please fill all required fields'); return;
  }
  if (phone.length !== 10 || isNaN(phone)) {
    toast('Please enter a valid 10-digit phone number'); return;
  }
  if (password !== password2) {
    toast('Passwords do not match'); return;
  }
  if (password.length < 6) {
    toast('Password must be at least 6 characters'); return;
  }

  try {
    const data = await api('POST', '/auth/register', { name, email, password, phone, outletId, staffId, role: 'staff' });
    toast(`Staff account created successfully! Your credentials have been registered.`);
    // Clear form
    document.getElementById('regStaffName').value = '';
    document.getElementById('regStaffEmail').value = '';
    document.getElementById('regStaffPhone').value = '';
    document.getElementById('regStaffPass').value = '';
    document.getElementById('regStaffPass2').value = '';
    // Switch back to login
    switchLoginTab('staff');
  } catch (err) { toast(err.message); }
}

function logout() {
  authToken = null; currentUser = null; currentStaff = null;
  cart = {}; drawerCart = {}; cartOutletId = null; OUTLETS = []; currentOrderId = null;
  cartState = { outletId: null, outletName: null, items: [], totalQty: 0, totalAmount: 0 };
  localStorage.removeItem('hh_student_auth');
  localStorage.removeItem('hh_cart');
  const floatBtn = document.getElementById('floatingCartBtn');
  if (floatBtn) floatBtn.style.display = 'none';
  closeGlobalCart();
  document.getElementById('tbRight').innerHTML =
    `<button class="tb-btn gold" onclick="navigate('login')">Log In</button>`;
  navigate('login');
}

// ═══════════════ HOME TABS ═══════════════
function switchHomeTab(tab) {
  document.querySelectorAll('.snav-item').forEach((el, i) =>
    el.classList.toggle('on', ['ports', 'discover', 'orders', 'history'][i] === tab)
  );
  document.querySelectorAll('.tab-section').forEach(el => el.classList.remove('on'));
  document.getElementById('htab-' + tab).classList.add('on');
  if (tab === 'orders' || tab === 'history') renderHomeOrders();
  if (tab === 'discover') initFoodDiscovery();
}

// ═══════════════ CAMPUS PORT DIRECTORY & HUB ═══════════════
function renderChartPorts() {
  const container = document.getElementById('chartPorts');
  if (!container) return;
  const query = (document.getElementById('portSearchInput')?.value || '').trim().toLowerCase();
  const openOnly = document.getElementById('portOpenOnly')?.checked || false;

  const filtered = OUTLETS.filter(o => {
    if (openOnly && o.status === 'closed') return false;
    if (query) {
      const hay = `${o.name} ${o.cuisine} ${o.cats.join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const openCnt = OUTLETS.filter(o => o.status !== 'closed').length;
  const sumEl = document.getElementById('chartOpenSummary');
  if (sumEl) {
    sumEl.textContent = `${openCnt} of ${OUTLETS.length} campus outlets accepting orders · showing ${filtered.length}`;
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:28px;color:var(--ink4);background:#fff;border-radius:10px;border:1px dashed var(--border2)">No outlets match your filter.</div>`;
    return;
  }

  container.innerHTML = filtered.map(o => {
    const sClass = o.status === 'open' ? 'pms-open' : o.status === 'busy' ? 'pms-busy' : 'pms-closed';
    const sLabel = o.status === 'open' ? 'Open' : o.status === 'busy' ? 'Busy' : 'Closed';
    const availCount = o.items.filter(i => i.stock).length;
    const isClosed = o.status === 'closed';
    return `<div class="port-card ${isClosed ? 'closed' : ''}" id="pm-${o.id}"
      onclick="${!isClosed ? `openDrawer('${o.id}')` : ''}"
      title="${escapeHtml(o.name)}">
      <div class="port-card-top">
        <div class="port-card-icon" style="background:${o.color};color:${o.dotColor}">${o.icon}</div>
        <div style="min-width:0;flex:1">
          <div class="port-card-name">${escapeHtml(o.name)}</div>
          <div class="port-card-cuisine">${escapeHtml(o.cuisine)}</div>
        </div>
      </div>
      <div class="port-card-meta">
        <span>⏱ ${escapeHtml(o.wait)} · ${availCount} items</span>
        <span class="pm-status ${sClass}">${sLabel}</span>
      </div>
      <div class="port-card-actions" onclick="event.stopPropagation()">
        <button class="port-card-btn" ${isClosed ? 'disabled' : `onclick="openDrawer('${o.id}')"`}>Quick Preview</button>
        <button class="port-card-btn primary" ${isClosed ? 'disabled' : `onclick="openOutletDirect('${o.id}')"`}>Full Menu →</button>
      </div>
    </div>`;
  }).join('');
}

function openOutletDirect(outletId) {
  const o = OUTLETS.find(x => x.id === outletId);
  if (!o || o.status === 'closed') return;
  loadOutletPage(outletId);
  navigate('outlet');
}

let currentDrawerOutlet = null;
function openDrawer(outletId) {
  const o = OUTLETS.find(x => x.id === outletId);
  if (!o) return;
  currentDrawerOutlet = o;
  selectedOutletId = outletId;
  drawerCat = 'All';

  document.querySelectorAll('.port-card').forEach(el => el.classList.remove('active'));
  document.getElementById('pm-' + outletId)?.classList.add('active');

  document.getElementById('pdIcon').textContent = o.icon;
  document.getElementById('pdName').textContent = o.name;
  document.getElementById('pdCuisine').textContent = o.cuisine;
  document.getElementById('pdWait').textContent = o.wait;

  const sClass = o.status === 'open' ? 'pms-open' : o.status === 'busy' ? 'pms-busy' : 'pms-closed';
  const sLabel = o.status === 'open' ? 'Open' : o.status === 'busy' ? 'Busy' : 'Closed';
  document.getElementById('pdStatusItem').innerHTML =
    `<span class="pm-status ${sClass}" style="margin-left:4px">${sLabel}</span>`;

  renderDrawerCats(o);
  renderDrawerItems(o);
  document.getElementById('portDrawer').classList.add('open');
  document.getElementById('btnGoToOrder').disabled = false;
}

function closeDrawer() {
  document.getElementById('portDrawer').classList.remove('open');
  document.querySelectorAll('.port-card').forEach(el => el.classList.remove('active'));
  selectedOutletId = null;
}

function renderDrawerCats(o) {
  document.getElementById('pdCats').innerHTML = o.cats.map(c =>
    `<div class="pdcat ${c === drawerCat ? 'on' : ''}" onclick="filterDrawer('${o.id}','${escapeHtml(c)}')">${escapeHtml(c)}</div>`
  ).join('');
}

function filterDrawer(id, cat) {
  drawerCat = cat;
  const o = OUTLETS.find(x => x.id === id);
  renderDrawerCats(o);
  renderDrawerItems(o);
}

function renderDrawerItems(o) {
  const items = drawerCat === 'All' ? o.items : o.items.filter(i => i.c === drawerCat);
  const avail = items.filter(i => i.stock);
  document.getElementById('pdItems').innerHTML = avail.length === 0
    ? `<div style="padding:24px;text-align:center;color:var(--ink4);font-size:13px">No available items in this category</div>`
    : items.map(i => {
      const isVeg = ['vegetarian', 'vegan'].includes(i.dietaryType);
      const nutrition = [];
      if (i.caloriesKcal) nutrition.push(`${i.caloriesKcal} kcal`);
      if (i.proteinGrams) nutrition.push(`${i.proteinGrams}g P`);
      if (i.carbohydratesGrams) nutrition.push(`${i.carbohydratesGrams}g C`);
      if (i.fatGrams) nutrition.push(`${i.fatGrams}g F`);
      const nutritionStr = nutrition.length > 0 ? nutrition.join(' · ') : 'Nutrition: N/A';
      const confidence = i.nutritionConfidence && i.nutritionConfidence !== 'Unavailable'
        ? `<span class="nut-confidence ${i.nutritionConfidence.toLowerCase()}">${i.nutritionConfidence}</span>`
        : '';
      const tags = [];
      if (i.spiceLevel && i.spiceLevel !== 'none') tags.push(`🌶️ ${i.spiceLevel}`);
      if (i.tasteTags && i.tasteTags.length > 0) tags.push(i.tasteTags.slice(0, 2).map(t => formatTag(t)).join(', '));
      if (i.foodTags && i.foodTags.length > 0) tags.push(i.foodTags.slice(0, 2).map(t => formatTag(t)).join(', '));
      return `<div class="pd-item ${!i.stock ? 'oos' : ''}">
        <div class="pdi-badge ${isVeg ? 'pdi-veg' : 'pdi-nv'}">${isVeg ? '🟢' : '🔴'}</div>
        <div class="pdi-body">
          <div class="pdi-name">${escapeHtml(i.n)}</div>
          <div class="pdi-desc">${escapeHtml(i.d)}</div>
          <div class="pdi-nutrition">${nutritionStr} ${confidence}</div>
          <div class="pdi-tags">${tags.map(t => `<span class="pdi-tag">${escapeHtml(t)}</span>`).join('')}</div>
        </div>
        <div class="pdi-right">
          <div class="pdi-price">₹${i.p}</div>
          ${i.stock
          ? `<button class="pdi-add" onclick="addDrawerCart('${o.id}','${i.id}','${i.n.replace(/'/g, "\\'")}',${i.p})">+</button>`
          : `<span style="font-size:9px;color:var(--ink4)">OOS</span>`}
        </div>
      </div>`;
    }).join('');
}

function addDrawerCart(outletId, itemId, name, price) {
  addToUnifiedCart(outletId, itemId, 1, false, name);
}

function updateDrawerCartDisplay() {
  const el = document.getElementById('drawerCart');
  if (!el) return;
  el.textContent = cartState.totalQty > 0
    ? `${cartState.totalQty} item${cartState.totalQty > 1 ? 's' : ''} · ₹${cartState.totalAmount} (${cartState.outletName || ''})`
    : 'empty';
}

function goToOutletPage() {
  if (!selectedOutletId) return;
  loadOutletPage(selectedOutletId);
  navigate('outlet');
  closeDrawer();
}

// ═══════════════ OUTLET PAGE ═══════════════
function loadOutletPage(outletId) {
  const o = OUTLETS.find(x => x.id === outletId);
  cartOutletId = outletId;

  document.getElementById('ohIcon').textContent = o.icon;
  document.getElementById('ohName').textContent = o.name;
  document.getElementById('ohCuisine').textContent = o.cuisine;

  const sClass = o.status === 'open' ? 'pms-open' : o.status === 'busy' ? 'pms-busy' : 'pms-closed';
  const sLabel = o.status === 'open' ? 'Open' : o.status === 'busy' ? 'Busy' : 'Closed';
  document.getElementById('ohMeta').innerHTML = `
    <span style="font-size:12px;color:var(--ink4)">⏱ ${o.wait}</span>
    <span class="pm-status ${sClass}" style="padding:5px 12px">${sLabel}</span>`;

  // Sidebar
  const sidebar = document.getElementById('outletSidebar');
  sidebar.innerHTML = `<div class="os-label" style="padding:20px 20px 8px">Categories</div>` +
    o.cats.filter(c => c !== 'All').map(c =>
      `<div class="os-cat" onclick="scrollToSection('${c}')">${c}</div>`
    ).join('');

  // Menu
  const menuEl = document.getElementById('outletMenu');
  const allCats = [...new Set(o.items.map(i => i.c))];
  menuEl.innerHTML = allCats.map(cat => {
    const catItems = o.items.filter(i => i.c === cat);
    return `<div class="menu-cat-section" id="sec-${cat}">
      <div class="mcs-title">${cat} <span class="mcs-count">${catItems.length} items</span></div>
      <div class="menu-items-grid">${catItems.map(item => {
      const isVeg = ['vegetarian', 'vegan'].includes(item.dietaryType);
      const nutrition = [];
      if (item.caloriesKcal) nutrition.push(`${item.caloriesKcal} kcal`);
      if (item.proteinGrams) nutrition.push(`${item.proteinGrams}g P`);
      if (item.carbohydratesGrams) nutrition.push(`${item.carbohydratesGrams}g C`);
      if (item.fatGrams) nutrition.push(`${item.fatGrams}g F`);
      const nutritionStr = nutrition.length > 0 ? nutrition.join(' · ') : 'Nutrition: N/A';
      const confidence = item.nutritionConfidence && item.nutritionConfidence !== 'Unavailable'
        ? `<span class="nut-confidence ${item.nutritionConfidence.toLowerCase()}">${item.nutritionConfidence}</span>`
        : '';
      const tags = [];
      if (item.spiceLevel && item.spiceLevel !== 'none') tags.push(`🌶️ ${item.spiceLevel}`);
      if (item.tasteTags && item.tasteTags.length > 0) tags.push(item.tasteTags.slice(0, 2).map(t => formatTag(t)).join(', '));
      if (item.foodTags && item.foodTags.length > 0) tags.push(item.foodTags.slice(0, 2).map(t => formatTag(t)).join(', '));
      return `
        <div class="menu-card ${!item.stock ? 'oos' : ''}"
          onclick="${item.stock ? `addToCart('${o.id}','${item.id}','${item.n.replace(/'/g, "\\'")}',${item.p})` : ''}">
          ${!item.stock ? '<div class="mc-oos-badge">Out of Stock</div>' : ''}
          <div class="mc-top">
            <div class="mc-icon ${isVeg ? 'mc-veg' : 'mc-nv'}">${isVeg ? '🟢' : '🔴'}</div>
            <div><div class="mc-name">${item.n}</div><div class="mc-desc">${item.d}</div></div>
          </div>
          <div class="mc-nutrition">${nutritionStr} ${confidence}</div>
          <div class="mc-tags">${tags.map(t => `<span class="mc-tag">${t}</span>`).join('')}</div>
          <div class="mc-footer">
            <div class="mc-price">₹${item.p}</div>
            ${item.stock ? `<button class="mc-add">+</button>` : ''}
          </div>
        </div>`;
    }).join('')}
      </div>
    </div>`;
  }).join('');
  renderCartPanel();
}

function scrollToSection(cat) {
  const el = document.getElementById('sec-' + cat);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelectorAll('.os-cat').forEach(el2 =>
    el2.classList.toggle('on', el2.textContent === cat)
  );
}

// ═══════════════ UNIFIED PERSISTENT CART ═══════════════
let cartState = { outletId: null, outletName: null, items: [], totalQty: 0, totalAmount: 0 };

function syncCartState(serverCart) {
  cartState = serverCart || { outletId: null, outletName: null, items: [], totalQty: 0, totalAmount: 0 };
  cartOutletId = cartState.outletId;
  cart = {};
  (cartState.items || []).forEach(i => {
    cart[i.menuItemId] = {
      id: i.menuItemId,
      itemCode: i.itemCode,
      name: i.name,
      price: i.price,
      qty: i.qty,
      outletId: cartState.outletId
    };
  });
  try {
    localStorage.setItem('hh_cart', JSON.stringify(cartState));
  } catch (e) { /* ignore storage errors */ }
  renderAllCartViews();
}

async function loadServerCart() {
  if (!authToken) return;
  try {
    const data = await api('GET', '/cart');
    syncCartState(data.cart);
  } catch (err) {
    try {
      const cached = localStorage.getItem('hh_cart');
      if (cached) syncCartState(JSON.parse(cached));
    } catch (e) { /* ignore */ }
  }
}

async function addToUnifiedCart(outletId, itemRef, qty = 1, replaceCart = false, label = '') {
  if (!authToken) { toast('Please log in as a student first'); return; }
  try {
    const data = await api('POST', '/cart/add', { itemId: itemRef, outletId, qty, replaceCart });
    syncCartState(data.cart);
    toast(`${label || 'Item'} added to cart`);
  } catch (err) {
    if (err.status === 409 && err.data?.conflict) {
      showCartConflictModal(err.data, outletId, itemRef, qty, label);
    } else {
      toast(err.message);
    }
  }
}

function showCartConflictModal(conflictData, outletId, itemRef, qty, label) {
  const msgEl = document.getElementById('cartConflictMsg');
  const btn = document.getElementById('btnConfirmReplaceCart');
  if (msgEl) {
    msgEl.textContent = conflictData.message || `Your cart has items from another outlet. Replace cart with ${conflictData.requestedOutletName}?`;
  }
  if (btn) {
    btn.onclick = async () => {
      closeModal('cartConflictModal');
      await addToUnifiedCart(outletId, itemRef, qty, true, label);
    };
  }
  openModal('cartConflictModal');
}

async function updateUnifiedCartQty(menuItemId, nextQty) {
  if (!authToken) return;
  try {
    const data = await api('PATCH', '/cart/item', { itemId: menuItemId, qty: nextQty });
    syncCartState(data.cart);
  } catch (err) { toast(err.message); }
}

async function clearUnifiedCart() {
  if (!authToken) return;
  try {
    const data = await api('DELETE', '/cart');
    syncCartState(data.cart);
    toast('Cart cleared');
  } catch (err) { toast(err.message); }
}

function openGlobalCart() {
  document.getElementById('globalCartDrawer')?.classList.add('open');
  document.getElementById('globalCartBackdrop')?.classList.add('open');
}

function closeGlobalCart() {
  document.getElementById('globalCartDrawer')?.classList.remove('open');
  document.getElementById('globalCartBackdrop')?.classList.remove('open');
}

function addToCart(outletId, itemId, name, price) {
  addToUnifiedCart(outletId, itemId, 1, false, name);
}

function removeFromCart(itemId) {
  const found = (cartState.items || []).find(i => i.menuItemId === itemId || i.itemCode === itemId);
  const nextQty = found ? found.qty - 1 : 0;
  updateUnifiedCartQty(itemId, nextQty);
}

function renderCartRowsHtml(items) {
  return items.map(i => `<div class="cart-item">
    <div class="ci-name">${escapeHtml(i.name)}<small>₹${i.price} each</small></div>
    <div class="ci-qty">
      <button class="ci-btn" onclick="updateUnifiedCartQty('${i.menuItemId}', ${i.qty - 1})" aria-label="Decrease quantity">−</button>
      <span class="ci-n">${i.qty}</span>
      <button class="ci-btn" onclick="updateUnifiedCartQty('${i.menuItemId}', ${i.qty + 1})" aria-label="Increase quantity">+</button>
    </div>
    <div class="ci-price">₹${i.price * i.qty}</div>
    <button class="ci-remove-btn" onclick="updateUnifiedCartQty('${i.menuItemId}', 0)" title="Remove item" aria-label="Remove item">🗑</button>
  </div>`).join('');
}

function renderCartPanel() {
  renderAllCartViews();
}

function renderAllCartViews() {
  const items = cartState.items || [];
  const totalQty = cartState.totalQty || 0;
  const totalAmt = cartState.totalAmount || 0;

  // 1. Floating Cart Button & Topbar Badge (always accessible when logged in as student)
  const floatBtn = document.getElementById('floatingCartBtn');
  if (floatBtn) {
    floatBtn.style.display = currentUser ? 'inline-flex' : 'none';
    const fcCount = document.getElementById('floatingCartCount');
    const fcTotal = document.getElementById('floatingCartTotal');
    if (fcCount) fcCount.textContent = `${totalQty} item${totalQty === 1 ? '' : 's'}`;
    if (fcTotal) fcTotal.textContent = `₹${totalAmt}`;
  }
  const tbCount = document.getElementById('tbCartCount');
  if (tbCount) tbCount.textContent = totalQty;

  // 2. Global Slide-Over Cart Drawer
  const gcOutlet = document.getElementById('gcOutletLabel');
  const gcItems = document.getElementById('gcItemsEl');
  const gcFooter = document.getElementById('gcFooter');
  if (gcItems && gcFooter) {
    if (gcOutlet) gcOutlet.textContent = items.length > 0 ? `From: ${cartState.outletName || ''}` : 'No outlet selected';
    if (items.length === 0) {
      gcItems.innerHTML = `<div class="cp-empty">Your cart is empty.<br><span style="font-size:11px;margin-top:6px;display:block">Add meals from any outlet, Food Discovery, or HELM AI</span></div>`;
      gcFooter.style.display = 'none';
    } else {
      gcItems.innerHTML = renderCartRowsHtml(items);
      document.getElementById('gcQtyCount').textContent = totalQty;
      document.getElementById('gcTotalAmt').textContent = `₹${totalAmt}`;
      gcFooter.style.display = 'block';
    }
  }

  // 3. Outlet Page Side Cart Panel
  const cartEl = document.getElementById('cartItemsEl');
  const footerEl = document.getElementById('cartFooter');
  const cpOutlet = document.getElementById('cpOutletName');
  const cpClear = document.getElementById('cpClearBtn');
  if (cartEl && footerEl) {
    if (cpOutlet) cpOutlet.textContent = items.length > 0 ? `From: ${cartState.outletName || ''}` : '';
    if (cpClear) cpClear.style.display = items.length > 0 ? 'inline-block' : 'none';
    if (items.length === 0) {
      cartEl.innerHTML = `<div class="cp-empty">Your cart is empty.<br><span style="font-size:11px;margin-top:6px;display:block">Add items from the menu</span></div>`;
      footerEl.style.display = 'none';
    } else {
      cartEl.innerHTML = renderCartRowsHtml(items);
      document.getElementById('cartTotal').textContent = `₹${totalAmt}`;
      footerEl.style.display = 'block';
    }
  }

  // 4. Port Quick Preview Drawer footer
  updateDrawerCartDisplay();
}

// ═══════════════ ORDER CONFIRM ═══════════════
function openOrderConfirm() {
  if (!cartState.items || cartState.items.length === 0) {
    toast('Your cart is empty');
    return;
  }
  resetConfirmModal();
  document.getElementById('confirmItems').innerHTML = cartState.items.map(i =>
    `<div class="confirm-item-row">
      <span>${escapeHtml(i.name)} × ${i.qty}</span>
      <span>₹${i.price * i.qty}</span>
    </div>`).join('');
  document.getElementById('confirmTotal').innerHTML =
    `<span>Total (${escapeHtml(cartState.outletName || '')})</span><span style="color:var(--gold)">₹${cartState.totalAmount}</span>`;
  openModal('confirmModal');
}

async function confirmOrder() {
  const items = (cartState.items || []).map(i => ({ itemId: i.menuItemId, qty: i.qty }));
  const total = cartState.totalAmount;
  const outletId = cartState.outletId;
  if (!outletId || items.length === 0) { toast('Cart is empty'); return; }

  try {
    const data = await api('POST', '/orders', { outletId, items });
    currentOrderId = data.order._id;
    syncCartState({ outletId: null, outletName: null, items: [], totalQty: 0, totalAmount: 0 });
    closeModal('confirmModal');
    showPaymentModal(data.order, total);
  } catch (err) { toast(err.message); }
}

// ═══════════════ PAYMENT MODAL ═══════════════
function showPaymentModal(order, total) {
  const outlet = OUTLETS.find(o => o.id === order.outletId);

  // Build modal HTML and inject into confirmModal (reuse it)
  const box = document.querySelector('#confirmModal .modal-box');
  box.innerHTML = `
    <div class="modal-title">Choose Payment
      <button class="modal-close" onclick="closeModal('confirmModal')">✕</button>
    </div>
    <div style="margin-bottom:18px;padding:14px 16px;background:var(--parchment);border-radius:8px;display:flex;justify-content:space-between;align-items:center">
      <span style="font-size:13px;color:var(--ink3)">${order.displayId} · ${outlet?.name || ''}</span>
      <span style="font-family:'Libre Baskerville',serif;font-size:18px;color:var(--gold)">₹${total}</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:10px">
      <button onclick="payUPI('${order._id}','${outlet?.upiId || ''}',${total},'${outlet?.upiQrUrl || ''}','${outlet?.upiName || outlet?.name || ''}')"
        style="width:100%;padding:13px;background:var(--teal);color:#fff;border-radius:8px;font-size:14px;font-weight:600;border:none;cursor:pointer;transition:all .18s"
        onmouseover="this.style.background=vars['--teal2']" onmouseout="this.style.background=vars['--teal']">
        📱 Pay via UPI / QR
      </button>
      <button onclick="payCash('${order._id}')"
        style="width:100%;padding:13px;background:transparent;color:var(--ink2);border-radius:8px;font-size:14px;font-weight:600;border:1.5px solid var(--border);cursor:pointer;transition:all .18s"
        onmouseover="this.style.background=vars['--parchment']" onmouseout="this.style.background='transparent'">
        💵 Pay Cash at Counter
      </button>
    </div>`;
  openModal('confirmModal');
}

// ── UPI Payment ────────────────────────────────────────────
function payUPI(orderId, upiId, amount, qrUrl, upiName) {
  if (!upiId) { toast('UPI not set up for this outlet yet'); return; }

  // UPI deep link — opens GPay/PhonePe/Paytm directly on mobile
  const upiLink = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(upiName)}&am=${amount}&cu=INR`;

  const box = document.querySelector('#confirmModal .modal-box');
  box.innerHTML = `
    <div class="modal-title" style="font-size:17px">Scan & Pay
      <button class="modal-close" onclick="closeModal('confirmModal')">✕</button>
    </div>
    <div style="text-align:center;margin-bottom:16px">
      <div style="font-size:13px;color:var(--ink4);margin-bottom:12px">
        Scan QR or tap the button to open your payment app
      </div>
      ${qrUrl
      ? `<img src="${API.replace('/api', '')}${qrUrl}" alt="UPI QR"
            style="width:180px;height:180px;border-radius:12px;border:1.5px solid var(--border);object-fit:contain;padding:8px"
            onerror="this.style.display='none'">`
      : `<div style="width:180px;height:180px;background:var(--parchment);border-radius:12px;border:1.5px solid var(--border);display:flex;align-items:center;justify-content:center;margin:0 auto;font-size:12px;color:var(--ink4)">QR image not set</div>`}
      <div style="margin-top:10px;font-size:12px;color:var(--ink4)">Pay to: <strong style="color:var(--ink)">${upiId}</strong></div>
    </div>
    <a href="${upiLink}"
      style="display:block;width:100%;padding:13px;background:var(--teal);color:#fff;border-radius:8px;font-size:14px;font-weight:600;text-align:center;text-decoration:none;margin-bottom:14px"
      onclick="toast('Opening your payment app...')">
      Open Payment App →
    </a>
    <div style="font-size:12px;color:var(--ink3);margin-bottom:8px;font-weight:600">Enter UTR after paying:</div>
    <div style="display:flex;gap:8px">
      <input id="utrInput" class="lform-input" placeholder="12-digit UTR number" maxlength="12"
        style="flex:1" oninput="this.value=this.value.replace(/\\D/g,'')">
      <button onclick="submitUTR('${orderId}','${upiId}')"
        style="padding:11px 18px;background:var(--teal);color:#fff;border-radius:8px;font-size:13px;font-weight:600;border:none;cursor:pointer;white-space:nowrap">
        Confirm ⚓
      </button>
    </div>
    <div style="font-size:10px;color:var(--ink4);margin-top:6px">UTR is the 12-digit reference shown in GPay/PhonePe after payment</div>`;
}

async function submitUTR(orderId, upiId) {
  const utr = document.getElementById('utrInput')?.value.trim();
  if (!utr || utr.length !== 12) { toast('Please enter a valid 12-digit UTR'); return; }
  try {
    await api('POST', '/payment/confirm', { orderId, utrNumber: utr, upiId });
    closeModal('confirmModal');
    resetConfirmModal();
    await renderHomeOrders();
    updateHeroStats();
    navigate('orders');
    await renderOrdersPage();
    toast(`Order confirmed! ⚓ UTR: ${utr}`);
  } catch (err) { toast(err.message); }
}

// ── Cash Payment ───────────────────────────────────────────
async function payCash(orderId) {
  try {
    await api('POST', '/payment/cash', { orderId });
    closeModal('confirmModal');
    resetConfirmModal();
    await renderHomeOrders();
    updateHeroStats();
    navigate('orders');
    await renderOrdersPage();
    toast('Order placed! Pay cash at the counter 💵');
  } catch (err) { toast(err.message); }
}

// Restore confirm modal to original state for next use
function resetConfirmModal() {
  const box = document.querySelector('#confirmModal .modal-box');
  box.innerHTML = `
    <div class="modal-title">Confirm Order
      <button class="modal-close" onclick="closeModal('confirmModal')">✕</button>
    </div>
    <div id="confirmItems" class="confirm-items"></div>
    <div id="confirmTotal" class="confirm-total-row"
      style="display:flex;justify-content:space-between;font-size:14px;font-weight:700;margin-bottom:18px"></div>
    <div class="mf-btns">
      <button class="btn-cancel" onclick="closeModal('confirmModal')">Cancel</button>
      <button class="btn-save" onclick="confirmOrder()">Place Order ⚓</button>
    </div>`;
}

// ═══════════════ ORDERS PAGE ═══════════════
async function renderOrdersPage() {
  const statusMap = {
    incoming: { badge: 'oc2b-recv', label: 'Received', done: [0], now: [1] },
    preparing: { badge: 'oc2b-prep', label: 'Preparing', done: [0, 1], now: [2] },
    ready: { badge: 'oc2b-ready', label: 'Ready ✓', done: [0, 1, 2], now: [3] },
    completed: { badge: 'oc2b-done', label: 'Done', done: [0, 1, 2, 3], now: [] },
    cancelled: { badge: 'oc2b-done', label: 'Cancelled', done: [], now: [] },
  };
  const steps = ['Received', 'Preparing', 'Ready', 'Done'];

  try {
    const data = await api('GET', '/orders/my');
    const orders = data.orders || [];
    const active = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');
    const completed = orders.filter(o => o.status === 'completed');

    const activeEl = document.getElementById('ordersActiveList');
    if (active.length === 0) {
      activeEl.innerHTML = `<div style="color:var(--ink4);font-size:13px;padding:20px 0">
        No active orders. <a href="#" onclick="navigate('home');return false" style="color:var(--teal)">Browse the ports →</a></div>`;
    } else {
      activeEl.innerHTML = active.map(ord => {
        const sm = statusMap[ord.status] || statusMap.incoming;
        const track = steps.map((s, i) => {
          const cls = sm.done.includes(i) ? 'done' : sm.now.includes(i) ? 'now' : '';
          return `<div class="otrack ${cls}"><div class="otdot"></div><div class="otlbl">${s}</div></div>`;
        }).join('');
        const itemStr = ord.items.map(i => `${i.name} × ${i.qty}`).join(', ');
        return `<div class="order-card2">
          <div class="oc2-top">
            <div class="oc2-ref">${ord.displayId}</div>
            <div class="oc2-outlet">${ord.outletName}</div>
            <div class="oc2-time">${new Date(ord.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
            <div class="oc2-badge ${sm.badge}">${sm.label}</div>
          </div>
          <div class="oc2-name">${ord.items[0]?.name || ''}${ord.items.length > 1 ? ` + ${ord.items.length - 1} more` : ''}</div>
          <div class="oc2-items">${itemStr}</div>
          <div class="oc2-track">${track}</div>
          <div class="oc2-total">₹${ord.total}</div>
        </div>`;
      }).join('');
    }

    // Completed orders (voyage log)
    const compEl = document.getElementById('ordersCompletedList');
    if (completed.length === 0) {
      compEl.innerHTML = `<div style="color:var(--ink4);font-size:13px;padding:20px 0">No completed orders yet.</div>`;
    } else {
      compEl.innerHTML = completed.map(ord => {
        const itemStr = ord.items.map(i => `${i.name} × ${i.qty}`).join(', ');
        return `<div class="order-card2">
          <div class="oc2-top">
            <div class="oc2-ref">${ord.displayId}</div>
            <div class="oc2-outlet">${ord.outletName}</div>
            <div class="oc2-time">${new Date(ord.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
            <div class="oc2-badge oc2b-done">Done</div>
          </div>
          <div class="oc2-name">${ord.items[0]?.name || ''}</div>
          <div class="oc2-items">${itemStr} · ₹${ord.total}</div>
          <div class="oc2-track">
            <div class="otrack done"><div class="otdot"></div><div class="otlbl">Received</div></div>
            <div class="otrack done"><div class="otdot"></div><div class="otlbl">Preparing</div></div>
            <div class="otrack done"><div class="otdot"></div><div class="otlbl">Ready</div></div>
            <div class="otrack done"><div class="otdot"></div><div class="otlbl">Done</div></div>
          </div>
          <div class="oc2-total">₹${ord.total}</div>
        </div>`;
      }).join('');
    }
  } catch (err) { console.error(err); }
}

// ═══════════════ HOME ORDERS ═══════════════
async function renderHomeOrders() {
  await renderOrdersPage();
  document.getElementById('homeOrdersList').innerHTML =
    document.getElementById('ordersActiveList').innerHTML;
  document.getElementById('homeHistoryList').innerHTML =
    document.getElementById('ordersCompletedList').innerHTML;
  updateHeroStats();
}

async function updateHeroStats() {
  try {
    const data = await api('GET', '/orders/my');
    const orders = data.orders || [];
    const active = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');
    const spent = orders.filter(o => o.paymentStatus === 'paid').reduce((s, o) => s + o.total, 0);
    document.getElementById('heroActiveCount').textContent = active.length;
    document.getElementById('heroSpent').textContent = `₹${spent}`;
  } catch (err) { /* silently ignore */ }
}

// ═══════════════ STAFF ═══════════════
function switchStaffTab(tab) {
  document.querySelectorAll('.staff-tab').forEach((el, i) =>
    el.classList.toggle('on', ['orders', 'menu', 'reports'][i] === tab)
  );
  document.querySelectorAll('.staff-tab-content').forEach(el => el.classList.remove('on'));
  document.getElementById('stc-' + tab).classList.add('on');
  if (tab === 'reports') loadStaffReports();
}

async function toggleOutletStatus(el) {
  const pill = document.getElementById('portStatusPill');
  const newStatus = el.checked ? 'open' : 'closed';
  try {
    await api('PATCH', `/outlets/${currentStaff.outletId}/status`, { status: newStatus });
    if (el.checked) {
      pill.textContent = 'OPEN';
      pill.className = 'tb-pill tp-online';
    } else {
      pill.textContent = 'CLOSED';
      pill.style.cssText = 'font-size:10px;padding:3px 10px;border-radius:20px;font-weight:600;background:rgba(139,58,42,.1);color:var(--rust);border:1px solid rgba(139,58,42,.2)';
    }
    toast(el.checked ? 'Port is now open' : 'Port marked as closed');
  } catch (err) { toast(err.message); el.checked = !el.checked; }
}

async function renderStaffOrders() {
  try {
    const data = await api('GET', `/orders/outlet/${currentStaff.outletId}`);
    const orders = data.orders || [];

    const incoming = orders.filter(o => o.status === 'incoming');
    const inProg = orders.filter(o => o.status === 'preparing' || o.status === 'ready');
    const done = orders.filter(o => o.status === 'completed');

    document.getElementById('sc-inc').textContent = incoming.length;
    document.getElementById('sc-prep').textContent = orders.filter(o => o.status === 'preparing').length;
    document.getElementById('sc-ready').textContent = orders.filter(o => o.status === 'ready').length;
    document.getElementById('sc-done').textContent = done.length;

    // Incoming queue
    const incEl = document.getElementById('staffIncoming');
    incEl.innerHTML = incoming.length
      ? incoming.map(ord => {
        const itemStr = ord.items.map(i => `${i.name} × ${i.qty}`).join(' · ');
        return `<div class="ticket">
            <div class="tk-head">
              <div class="tk-ref">${ord.displayId}</div>
              <div class="tk-cust">${ord.studentName || 'Student'}</div>
              <div class="tk-time">${new Date(ord.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            <div class="tk-items">${itemStr}</div>
            <div class="tk-amt">₹${ord.total}
              <span style="font-size:9px;font-weight:400;color:var(--ink4);margin-left:6px">
                ${ord.paymentMethod === 'upi' ? '📱 UPI' : '💵 Cash'}
              </span>
            </div>
            <div class="tk-btns">
              <button class="tkbtn tkbtn-acc" onclick="staffAct('${ord._id}','accept')">Accept</button>
              <button class="tkbtn tkbtn-dec" onclick="staffAct('${ord._id}','cancel')">Decline</button>
            </div>
          </div>`;
      }).join('')
      : `<div style="color:var(--ink4);font-size:12px;padding:16px 0;grid-column:span 2">No incoming orders at the moment.</div>`;

    // In progress
    const progEl = document.getElementById('staffInProgress');
    progEl.innerHTML = inProg.map(ord => {
      const isReady = ord.status === 'ready';
      const pct = isReady ? 90 : 40;
      const itemStr = ord.items.map(i => `${i.name} × ${i.qty}`).join(' · ');
      return `<div class="ipcard">
        <div class="tk-head">
          <div class="tk-ref">${ord.displayId}</div>
          <div class="tk-cust">${ord.studentName || 'Student'}</div>
          <div class="tk-time">${isReady ? 'Ready' : 'Preparing...'}</div>
        </div>
        <div class="tk-items">${itemStr}</div>
        <div class="ip-bar"><div class="ip-fill" style="width:${pct}%"></div></div>
        <div class="ip-steps">
          <span class="ips done">Received</span>
          <span class="ips done">Accepted</span>
          <span class="ips ${isReady ? 'done' : 'now'}">Preparing</span>
          <span class="ips ${isReady ? 'now' : ''}">Ready</span>
        </div>
        <div class="tk-btns" style="margin-top:10px">
          ${isReady
          ? `<button class="tkbtn tkbtn-done" onclick="staffAct('${ord._id}','complete')">Mark Complete ✓</button>`
          : `<button class="tkbtn tkbtn-next" onclick="staffAct('${ord._id}','ready')">Mark Ready →</button>`}
        </div>
      </div>`;
    }).join('');
  } catch (err) { console.error(err); }
}

async function staffAct(mongoId, action) {
  try {
    await api('PATCH', `/orders/${mongoId}/status`, { action });
    if (action === 'complete') toast('Order completed!');
    if (action === 'cancel') toast('Order declined');
    await renderStaffOrders();
  } catch (err) { toast(err.message); }
}

// ── Staff Menu ─────────────────────────────────────────────
function renderStaffMenu() {
  const outlet = currentStaff?.outlet;
  if (!outlet) return;
  const el = document.getElementById('staffMenuTable');
  el.innerHTML = `<div class="mmtable">
    <div class="mmt-hdr"><div>Item</div><div>Category</div><div>Price</div><div>Nutrition</div><div>Dietary</div><div>Spice</div><div>Availability</div><div>Actions</div></div>
    ${outlet.items.map(item => {
    const isVeg = ['vegetarian', 'vegan'].includes(item.dietaryType);
    const nutrition = [];
    if (item.caloriesKcal) nutrition.push(`${item.caloriesKcal} kcal`);
    if (item.proteinGrams) nutrition.push(`${item.proteinGrams}g P`);
    if (item.carbohydratesGrams) nutrition.push(`${item.carbohydratesGrams}g C`);
    if (item.fatGrams) nutrition.push(`${item.fatGrams}g F`);
    const nutritionStr = nutrition.length > 0 ? nutrition.join(' · ') : '—';
    const confidence = item.nutritionConfidence && item.nutritionConfidence !== 'Unavailable'
      ? `<span class="nut-confidence ${item.nutritionConfidence.toLowerCase()}">${item.nutritionConfidence}</span>`
      : '';
    return `
      <div class="mmt-row" id="mmr-${item.id}">
        <div><div class="mmr-name">${item.n}</div><div class="mmr-cat">${item.c} · ${isVeg ? '🟢 Veg' : '🔴 Non-Veg'}</div></div>
        <div style="font-size:11px;color:var(--ink4)">${item.c}</div>
        <div class="mmr-price">₹${item.p}</div>
        <div style="font-size:10px;color:var(--ink3)">${nutritionStr} ${confidence}</div>
        <div style="font-size:10px;color:var(--ink3);text-transform:capitalize">${item.dietaryType || 'vegetarian'}</div>
        <div style="font-size:10px;color:var(--ink3)">${item.spiceLevel || 'none'}</div>
        <div class="tog-wr">
          <div class="tog2 ${item.stock ? 'on' : ''}" onclick="toggleStock('${outlet.id}','${item.id}',this)"></div>
          <span class="tog2-lbl">${item.stock ? 'In Stock' : 'Out'}</span>
        </div>
        <div class="mmr-btns">
          <button class="mmr-btn" onclick="editItem('${outlet.id}','${item.id}')">Edit</button>
          <button class="mmr-btn del" onclick="delItem('${outlet.id}','${item.id}')">Del</button>
        </div>
      </div>`;
  }).join('')}
  </div>`;
}

async function toggleStock(outletId, itemId, el) {
  const outlet = OUTLETS.find(o => o.id === outletId);
  const item = outlet?.items.find(i => i.id === itemId);
  if (!item) return;
  const newVal = !item.stock;
  try {
    await api('PATCH', `/outlets/${outletId}/menu/${itemId}`, { inStock: newVal });
    item.stock = newVal;
    el.classList.toggle('on');
    el.nextElementSibling.textContent = newVal ? 'In Stock' : 'Out';
    toast(`${item.n} → ${newVal ? 'available' : 'out of stock'}`);
  } catch (err) { toast(err.message); }
}

async function editPrice(outletId, itemId) {
  const outlet = OUTLETS.find(o => o.id === outletId);
  const item = outlet?.items.find(i => i.id === itemId);
  if (!item) return;
  const np = prompt(`New price for "${item.n}" (current ₹${item.p}):`, item.p);
  if (np && !isNaN(np) && +np > 0) {
    try {
      await api('PATCH', `/outlets/${outletId}/menu/${itemId}`, { price: +np });
      item.p = +np;
      renderStaffMenu();
      toast(`Price updated to ₹${item.p}`);
    } catch (err) { toast(err.message); }
  }
}

async function editItem(outletId, itemId) {
  const outlet = OUTLETS.find(o => o.id === outletId);
  const item = outlet?.items.find(i => i.id === itemId);
  if (!item) return;

  // Populate edit modal (reuse addItemModal)
  document.getElementById('newName').value = item.n;
  document.getElementById('newDesc').value = item.d || '';
  document.getElementById('newPrice').value = item.p;
  document.getElementById('newCat').value = item.c;
  document.getElementById('newPrepTime').value = item.preparationTime || 15;
  document.getElementById('newServingSize').value = item.servingSizeGrams || 250;
  document.getElementById('newDietaryType').value = item.dietaryType || 'vegetarian';
  document.getElementById('newStock').value = item.stock ? '1' : '0';
  document.getElementById('newSpiceLevel').value = item.spiceLevel || 'none';
  document.getElementById('newSweetnessLevel').value = item.sweetnessLevel || 'none';
  document.getElementById('newTasteTags').value = (item.tasteTags || []).join(', ');
  document.getElementById('newFoodTags').value = (item.foodTags || []).join(', ');
  document.getElementById('newIngredients').value = (item.ingredients || []).join(', ');
  document.getElementById('newIngredientDescriptions').value = item.ingredientDescriptions || '';
  document.getElementById('newAllergens').value = (item.allergens || []).join(', ');
  document.getElementById('newCalories').value = item.caloriesKcal || '';
  document.getElementById('newProtein').value = item.proteinGrams || '';
  document.getElementById('newCarbs').value = item.carbohydratesGrams || '';
  document.getElementById('newFat').value = item.fatGrams || '';
  document.getElementById('newFiber').value = item.fiberGrams || '';
  document.getElementById('newSugar').value = item.sugarGrams || '';
  document.getElementById('newSodium').value = item.sodiumMg || '';
  document.getElementById('newNutritionSource').value = item.nutritionSource || '';
  document.getElementById('newNutritionVerified').value = item.nutritionVerified ? 'true' : 'false';

  // Change modal to edit mode
  const modalBox = document.querySelector('#addItemModal .modal-box');
  modalBox.dataset.editItemId = itemId;
  modalBox.dataset.editOutletId = outletId;
  document.querySelector('#addItemModal .modal-title').innerHTML = 'Edit Menu Item <button class="modal-close" onclick="closeModal(\'addItemModal\')">✕</button>';
  document.querySelector('#addItemModal .btn-save').textContent = 'Save Changes';
  document.querySelector('#addItemModal .btn-save').onclick = saveItemEdit;

  openModal('addItemModal');
}

async function saveItemEdit() {
  const itemId = document.querySelector('#addItemModal .modal-box').dataset.editItemId;
  const outletId = document.querySelector('#addItemModal .modal-box').dataset.editOutletId;
  if (!itemId || !outletId) return;

  const name = document.getElementById('newName').value.trim();
  const price = parseInt(document.getElementById('newPrice').value);
  if (!name || !price) { toast('Please fill name and price'); return; }

  const outlet = currentStaff.outlet;
  try {
    await api('PATCH', `/outlets/${outletId}/menu/${itemId}`, {
      name,
      description: document.getElementById('newDesc').value || 'Fresh item',
      price,
      category: document.getElementById('newCat').value,
      isVeg: document.getElementById('newDietaryType').value !== 'non_vegetarian',
      dietaryType: document.getElementById('newDietaryType').value,
      inStock: document.getElementById('newStock').value === '1',
      preparationTime: parseInt(document.getElementById('newPrepTime').value) || 15,
      servingSizeGrams: parseInt(document.getElementById('newServingSize').value) || 250,
      spiceLevel: document.getElementById('newSpiceLevel').value,
      sweetnessLevel: document.getElementById('newSweetnessLevel').value,
      tasteTags: document.getElementById('newTasteTags').value.split(',').map(t => t.trim()).filter(t => t),
      foodTags: document.getElementById('newFoodTags').value.split(',').map(t => t.trim()).filter(t => t),
      ingredients: document.getElementById('newIngredients').value.split(',').map(t => t.trim()).filter(t => t),
      ingredientDescriptions: document.getElementById('newIngredientDescriptions').value.trim(),
      allergens: document.getElementById('newAllergens').value.split(',').map(t => t.trim()).filter(t => t),
      caloriesKcal: parseInt(document.getElementById('newCalories').value) || null,
      proteinGrams: parseFloat(document.getElementById('newProtein').value) || null,
      carbohydratesGrams: parseFloat(document.getElementById('newCarbs').value) || null,
      fatGrams: parseFloat(document.getElementById('newFat').value) || null,
      fiberGrams: parseFloat(document.getElementById('newFiber').value) || null,
      sugarGrams: parseFloat(document.getElementById('newSugar').value) || null,
      sodiumMg: parseInt(document.getElementById('newSodium').value) || null,
      nutritionSource: document.getElementById('newNutritionSource').value || '',
      nutritionVerified: document.getElementById('newNutritionVerified').value === 'true'
    });

    // Update local item
    const item = outlet.items.find(i => i.id === itemId);
    if (item) {
      Object.assign(item, {
        n: name, d: document.getElementById('newDesc').value, p: price, c: document.getElementById('newCat').value,
        v: document.getElementById('newDietaryType').value !== 'non_vegetarian', stock: document.getElementById('newStock').value === '1',
        preparationTime: parseInt(document.getElementById('newPrepTime').value) || 15,
        dietaryType: document.getElementById('newDietaryType').value,
        spiceLevel: document.getElementById('newSpiceLevel').value,
        sweetnessLevel: document.getElementById('newSweetnessLevel').value,
        tasteTags: document.getElementById('newTasteTags').value.split(',').map(t => t.trim()).filter(t => t),
        foodTags: document.getElementById('newFoodTags').value.split(',').map(t => t.trim()).filter(t => t),
        ingredients: document.getElementById('newIngredients').value.split(',').map(t => t.trim()).filter(t => t),
        ingredientDescriptions: document.getElementById('newIngredientDescriptions').value.trim(),
        allergens: document.getElementById('newAllergens').value.split(',').map(t => t.trim()).filter(t => t),
        caloriesKcal: parseInt(document.getElementById('newCalories').value) || null,
        proteinGrams: parseFloat(document.getElementById('newProtein').value) || null,
        carbohydratesGrams: parseFloat(document.getElementById('newCarbs').value) || null,
        fatGrams: parseFloat(document.getElementById('newFat').value) || null,
        fiberGrams: parseFloat(document.getElementById('newFiber').value) || null,
        sugarGrams: parseFloat(document.getElementById('newSugar').value) || null,
        sodiumMg: parseInt(document.getElementById('newSodium').value) || null,
        nutritionSource: document.getElementById('newNutritionSource').value || '',
        nutritionVerified: document.getElementById('newNutritionVerified').value === 'true'
      });
    }

    // Reset modal to add mode
    document.querySelector('#addItemModal .modal-title').innerHTML = 'Add Menu Item <button class="modal-close" onclick="closeModal(\'addItemModal\')">✕</button>';
    document.querySelector('#addItemModal .btn-save').textContent = 'Add to Manifest';
    document.querySelector('#addItemModal .btn-save').onclick = addMenuItem;
    delete document.querySelector('#addItemModal .modal-box').dataset.editItemId;
    delete document.querySelector('#addItemModal .modal-box').dataset.editOutletId;

    closeModal('addItemModal');
    renderStaffMenu();
    // Reset form fields
    document.getElementById('newName').value = '';
    document.getElementById('newPrice').value = '';
    document.getElementById('newDesc').value = '';
    document.getElementById('newPrepTime').value = '';
    document.getElementById('newServingSize').value = '';
    document.getElementById('newDietaryType').value = 'vegetarian';
    document.getElementById('newStock').value = '1';
    document.getElementById('newSpiceLevel').value = 'none';
    document.getElementById('newSweetnessLevel').value = 'none';
    document.getElementById('newTasteTags').value = '';
    document.getElementById('newFoodTags').value = '';
    document.getElementById('newIngredients').value = '';
    document.getElementById('newIngredientDescriptions').value = '';
    document.getElementById('newAllergens').value = '';
    document.getElementById('newCalories').value = '';
    document.getElementById('newProtein').value = '';
    document.getElementById('newCarbs').value = '';
    document.getElementById('newFat').value = '';
    document.getElementById('newFiber').value = '';
    document.getElementById('newSugar').value = '';
    document.getElementById('newSodium').value = '';
    document.getElementById('newNutritionSource').value = '';
    document.getElementById('newNutritionVerified').value = 'false';

    toast(`${name} updated`);
  } catch (err) { toast(err.message); }
}

async function delItem(outletId, itemId) {
  const outlet = OUTLETS.find(o => o.id === outletId);
  const item = outlet?.items.find(i => i.id === itemId);
  if (!item || !confirm(`Remove "${item.n}"?`)) return;
  try {
    await api('DELETE', `/outlets/${outletId}/menu/${itemId}`);
    outlet.items = outlet.items.filter(i => i.id !== itemId);
    renderStaffMenu();
    toast(`${item.n} removed`);
  } catch (err) { toast(err.message); }
}

function openAddModal() { openModal('addItemModal'); }

async function addMenuItem() {
  const name = document.getElementById('newName').value.trim();
  const price = parseInt(document.getElementById('newPrice').value);
  if (!name || !price) { toast('Please fill name and price'); return; }
  const outlet = currentStaff.outlet;
  try {
    const data = await api('POST', `/outlets/${outlet.id}/menu`, {
      name,
      description: document.getElementById('newDesc').value || 'Fresh item',
      price,
      category: document.getElementById('newCat').value,
      isVeg: document.getElementById('newDietaryType').value !== 'non_vegetarian',
      dietaryType: document.getElementById('newDietaryType').value,
      inStock: document.getElementById('newStock').value === '1',
      preparationTime: parseInt(document.getElementById('newPrepTime').value) || 15,
      servingSizeGrams: parseInt(document.getElementById('newServingSize').value) || 250,
      spiceLevel: document.getElementById('newSpiceLevel').value,
      sweetnessLevel: document.getElementById('newSweetnessLevel').value,
      tasteTags: document.getElementById('newTasteTags').value.split(',').map(t => t.trim()).filter(t => t),
      foodTags: document.getElementById('newFoodTags').value.split(',').map(t => t.trim()).filter(t => t),
      ingredients: document.getElementById('newIngredients').value.split(',').map(t => t.trim()).filter(t => t),
      ingredientDescriptions: document.getElementById('newIngredientDescriptions').value.trim(),
      allergens: document.getElementById('newAllergens').value.split(',').map(t => t.trim()).filter(t => t),
      caloriesKcal: parseInt(document.getElementById('newCalories').value) || null,
      proteinGrams: parseFloat(document.getElementById('newProtein').value) || null,
      carbohydratesGrams: parseFloat(document.getElementById('newCarbs').value) || null,
      fatGrams: parseFloat(document.getElementById('newFat').value) || null,
      fiberGrams: parseFloat(document.getElementById('newFiber').value) || null,
      sugarGrams: parseFloat(document.getElementById('newSugar').value) || null,
      sodiumMg: parseInt(document.getElementById('newSodium').value) || null,
      nutritionSource: document.getElementById('newNutritionSource').value || '',
      nutritionVerified: document.getElementById('newNutritionVerified').value === 'true'
    });
    // Add to local OUTLETS array so it shows immediately
    outlet.items.push({
      id: data.item._id, n: name,
      d: data.item.description, p: price,
      c: data.item.category, v: data.item.isVeg, stock: data.item.inStock,
      preparationTime: data.item.preparationTime,
      dietaryType: data.item.dietaryType,
      spiceLevel: data.item.spiceLevel,
      sweetnessLevel: data.item.sweetnessLevel,
      tasteTags: data.item.tasteTags,
      foodTags: data.item.foodTags,
      ingredients: data.item.ingredients,
      ingredientDescriptions: data.item.ingredientDescriptions,
      allergens: data.item.allergens,
      caloriesKcal: data.item.caloriesKcal,
      proteinGrams: data.item.proteinGrams,
      carbohydratesGrams: data.item.carbohydratesGrams,
      fatGrams: data.item.fatGrams,
      servingSizeGrams: data.item.servingSizeGrams,
      fiberGrams: data.item.fiberGrams,
      sugarGrams: data.item.sugarGrams,
      sodiumMg: data.item.sodiumMg,
      nutritionSource: data.item.nutritionSource,
      nutritionVerified: data.item.nutritionVerified,
      nutritionLastUpdated: data.item.nutritionLastUpdated,
      nutritionConfidence: data.item.nutritionConfidence
    });
    closeModal('addItemModal');
    renderStaffMenu();
    // Reset form
    document.getElementById('newName').value = '';
    document.getElementById('newPrice').value = '';
    document.getElementById('newDesc').value = '';
    document.getElementById('newPrepTime').value = '';
    document.getElementById('newServingSize').value = '';
    document.getElementById('newDietaryType').value = 'vegetarian';
    document.getElementById('newStock').value = '1';
    document.getElementById('newSpiceLevel').value = 'none';
    document.getElementById('newSweetnessLevel').value = 'none';
    document.getElementById('newTasteTags').value = '';
    document.getElementById('newFoodTags').value = '';
    document.getElementById('newIngredients').value = '';
    document.getElementById('newIngredientDescriptions').value = '';
    document.getElementById('newAllergens').value = '';
    document.getElementById('newCalories').value = '';
    document.getElementById('newProtein').value = '';
    document.getElementById('newCarbs').value = '';
    document.getElementById('newFat').value = '';
    document.getElementById('newFiber').value = '';
    document.getElementById('newSugar').value = '';
    document.getElementById('newSodium').value = '';
    document.getElementById('newNutritionSource').value = '';
    document.getElementById('newNutritionVerified').value = 'false';
    toast(`${name} added to the manifest`);
  } catch (err) { toast(err.message); }
}

// ── Staff Reports ──────────────────────────────────────────
async function loadStaffReports() {
  try {
    const data = await api('GET', `/payment/outlet/${currentStaff.outletId}/summary`);
    const s = data.summary;
    // Update the stat cards in the reports tab
    const cards = document.querySelectorAll('#stc-reports .scard-num');
    if (cards[0]) cards[0].textContent = `₹${s.totalRevenue.toLocaleString('en-IN')}`;
    if (cards[1]) cards[1].textContent = s.totalOrders;
  } catch (err) { console.error(err); }
}

// ═══════════════ MODALS ═══════════════
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('.modal-ov').forEach(el =>
  el.addEventListener('click', e => { if (e.target === el) el.classList.remove('open'); })
);

// ═══════════════ TOAST ═══════════════
function toast(msg, dur = 2600) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), dur);
}

// ═══════════════ FOOD DISCOVERY ═══════════════
const TASTE_TAGS = ['spicy', 'sweet', 'sour', 'savory', 'tangy', 'cheesy', 'crispy', 'creamy'];
const NUTRITION_TAGS = ['high_protein', 'low_calorie', 'low_fat', 'high_fiber', 'balanced'];
const DIETARY_TAGS = ['vegetarian', 'vegan', 'non_vegetarian', 'egg'];
const BUDGET_OPTIONS = [50, 100, 150, 200];

function initFoodDiscovery() {
  if (allMenuItems.length === 0) buildAllMenuItems();
  renderFilterChips();
  updateDiscoverResults();
  initSmartMealIntelligence();
}

function buildAllMenuItems() {
  allMenuItems = [];
  OUTLETS.forEach(outlet => {
    (outlet.items || []).forEach(item => {
      if (item.stock) {
        allMenuItems.push({ ...item, outletId: outlet.id, outletName: outlet.name });
      }
    });
  });
}

function renderFilterChips() {
  // Taste
  document.getElementById('tasteFilterChips').innerHTML = TASTE_TAGS.map(tag =>
    `<button class="filter-chip ${discoverFilters.taste.includes(tag) ? 'active' : ''}"
      onclick="toggleFilter('taste', '${tag}')">${formatTag(tag)}</button>`
  ).join('');

  // Nutrition
  document.getElementById('nutritionFilterChips').innerHTML = NUTRITION_TAGS.map(tag =>
    `<button class="filter-chip ${discoverFilters.nutrition.includes(tag) ? 'active' : ''}"
      onclick="toggleFilter('nutrition', '${tag}')">${formatTag(tag)}</button>`
  ).join('');

  // Dietary
  document.getElementById('dietaryFilterChips').innerHTML = DIETARY_TAGS.map(tag =>
    `<button class="filter-chip ${discoverFilters.dietary.includes(tag) ? 'active' : ''}"
      onclick="toggleFilter('dietary', '${tag}')">${formatTag(tag)}</button>`
  ).join('');

  // Budget
  document.getElementById('budgetFilterChips').innerHTML = BUDGET_OPTIONS.map(budget =>
    `<button class="filter-chip ${discoverFilters.budget === budget ? 'active' : ''}"
      onclick="toggleFilter('budget', ${budget})">Under ₹${budget}</button>`
  ).join('');

  // Outlets
  document.getElementById('outletFilterChips').innerHTML = OUTLETS.filter(o => o.status !== 'closed').map(outlet =>
    `<button class="filter-chip ${discoverFilters.outlet === outlet.id ? 'active' : ''}"
      onclick="toggleFilter('outlet', '${outlet.id}')">${outlet.icon} ${outlet.name}</button>`
  ).join('');
}

function formatTag(tag) {
  return tag.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function toggleFilter(category, value) {
  if (category === 'budget' || category === 'outlet') {
    discoverFilters[category] = discoverFilters[category] === value ? null : value;
  } else {
    const idx = discoverFilters[category].indexOf(value);
    if (idx === -1) discoverFilters[category].push(value);
    else discoverFilters[category].splice(idx, 1);
  }
  renderFilterChips();
  updateDiscoverResults();
}

function clearFilter(category) {
  if (category === 'budget' || category === 'outlet') {
    discoverFilters[category] = null;
  } else {
    discoverFilters[category] = [];
  }
  renderFilterChips();
  updateDiscoverResults();
}

function clearAllFilters() {
  discoverFilters = { taste: [], nutrition: [], dietary: [], budget: null, outlet: null };
  document.getElementById('customBudgetInput').value = '';
  renderFilterChips();
  updateDiscoverResults();
}

function applyCustomBudget() {
  const val = parseInt(document.getElementById('customBudgetInput').value);
  if (val && val > 0) {
    discoverFilters.budget = val;
    renderFilterChips();
    updateDiscoverResults();
  }
}

function updateDiscoverResults() {
  let filtered = allMenuItems.filter(item => {
    // Taste filter
    if (discoverFilters.taste.length > 0) {
      const itemTaste = item.tasteTags || [];
      if (!discoverFilters.taste.some(t => itemTaste.includes(t))) return false;
    }
    // Nutrition filter
    if (discoverFilters.nutrition.length > 0) {
      const itemFood = item.foodTags || [];
      if (!discoverFilters.nutrition.some(t => itemFood.includes(t))) return false;
    }
    // Dietary filter
    if (discoverFilters.dietary.length > 0) {
      if (!discoverFilters.dietary.includes(item.dietaryType)) return false;
    }
    // Budget filter
    if (discoverFilters.budget !== null) {
      if (item.price > discoverFilters.budget) return false;
    }
    // Outlet filter
    if (discoverFilters.outlet !== null) {
      if (item.outletId !== discoverFilters.outlet) return false;
    }
    return true;
  });

  // Sort by relevance (could add more sophisticated ranking)
  filtered.sort((a, b) => a.price - b.price);

  document.getElementById('discoverCount').textContent =
    filtered.length > 0 ? `Found ${filtered.length} item${filtered.length !== 1 ? 's' : ''}` : 'No items match your filters';

  document.getElementById('discoverResultsGrid').innerHTML = filtered.length === 0
    ? `<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--ink4)">No items match your filters. Try adjusting your selection.</div>`
    : filtered.map(item => renderDiscoverCard(item)).join('');
}

function renderDiscoverCard(item) {
  const isVeg = ['vegetarian', 'vegan'].includes(item.dietaryType);
  const nutrition = [];
  if (item.caloriesKcal) nutrition.push(`${item.caloriesKcal} kcal`);
  if (item.proteinGrams) nutrition.push(`${item.proteinGrams}g protein`);
  if (item.carbohydratesGrams) nutrition.push(`${item.carbohydratesGrams}g carbs`);
  if (item.fatGrams) nutrition.push(`${item.fatGrams}g fat`);

  const tags = [];
  if (item.dietaryType) tags.push({ text: formatTag(item.dietaryType), class: 'nutrition' });
  if (item.spiceLevel && item.spiceLevel !== 'none') tags.push({ text: item.spiceLevel, class: 'nutrition' });
  if (item.tasteTags && item.tasteTags.length > 0) {
    item.tasteTags.slice(0, 2).forEach(t => tags.push({ text: formatTag(t), class: '' }));
  }
  if (item.foodTags && item.foodTags.length > 0) {
    item.foodTags.slice(0, 2).forEach(t => tags.push({ text: formatTag(t), class: 'nutrition' }));
  }

  return `<div class="discover-card">
    <div class="dc-badge ${isVeg ? 'veg' : 'nonveg'}">${isVeg ? '🟢 Veg' : '🔴 Non-Veg'}</div>
    <div class="dc-top">
      <div class="dc-icon ${isVeg ? 'veg' : 'nonveg'}">${isVeg ? '🟢' : '🔴'}</div>
      <div>
        <div class="dc-name">${item.n}</div>
        <div class="dc-desc">${item.d}</div>
      </div>
    </div>
    <div class="dc-meta">
      ${tags.map(t => `<span class="dc-tag ${t.class}">${t.text}</span>`).join('')}
      <span class="dc-tag">${item.outletName}</span>
    </div>
    <div class="dc-footer">
      <div class="dc-price">₹${item.p}</div>
      <button class="dc-add" onclick="addToCartFromDiscovery('${item.outletId}','${item.id}','${item.n.replace(/'/g, "\\'")}',${item.p})">+</button>
    </div>
  </div>`;
}

function addToCartFromDiscovery(outletId, itemId, name, price) {
  addToUnifiedCart(outletId, itemId, 1, false, name);
}

// ═══════════════ HELM AI CHAT ═══════════════
async function openAIChat() {
  openModal('aiChatModal');
  await loadAIProviderStatus();
  renderAISuggestedPrompts();
  if (aiChatHistory.length === 0) {
    addAIMessage('assistant', `Ahoy! I'm **HELM AI**, your campus food & nutrition companion 🤖

Try asking me things like:
• "Suggest something high in protein" → then "Which one is cheapest?"
• "Recommend a meal below 500 calories"
• "Add two Paneer Momos to my cart" / "Show my cart"
• "Compare Paneer Burrito and Chicken Burrito"
• "How much protein will I get if I order two servings?"
• "Explain a food-category prediction"`);
  } else {
    renderAIChatHistory();
  }
  document.getElementById('aiChatInput').focus();
}

async function loadAIProviderStatus() {
  try {
    const data = await api('GET', '/ai/provider');
    const provider = data.provider;
    const statusEl = document.getElementById('aiProviderStatus');
    if (provider.isReal) {
      statusEl.innerHTML = `🟢 LLM Grounded Mode (${escapeHtml(provider.provider)} · ${escapeHtml(provider.model)})`;
    } else {
      statusEl.innerHTML = `🟡 Deterministic Fallback Mode (database &amp; ML grounded · no external LLM key)`;
    }
  } catch (err) {
    document.getElementById('aiProviderStatus').textContent = '⚪ Provider status unknown';
  }
}

function renderAISuggestedPrompts() {
  const prompts = [
    { text: 'Highest-protein outlet 💪', query: 'Which outlet has the highest-protein meals?' },
    { text: 'Under 500 kcal 📉', query: 'Recommend a meal below 500 calories' },
    { text: 'Who serves burritos? 🌯', query: 'Which outlet serves burritos?' },
    { text: 'Meals with eggs 🍳', query: 'Which meals contain eggs?' },
    { text: 'Compare Paneer & Dal 🆚', query: 'Compare Paneer Butter Masala and Dal Makhani' },
    { text: 'Add 2 Paneer Momos 🛒', query: 'Add two Paneer Momos to my cart' },
    { text: 'Show my cart 🧾', query: 'Show my cart' },
    { text: 'Explain category ML 🧠', query: 'Explain a food-category prediction' }
  ];
  document.getElementById('aiSuggestedPrompts').innerHTML = prompts.map(p =>
    `<button class="ai-suggested-prompt" onclick="sendAIMessage('${p.query.replace(/'/g, "\\'")}')">${p.text}</button>`
  ).join('');
}

async function sendAIMessage(prefill = null) {
  const input = document.getElementById('aiChatInput');
  const message = prefill || input.value.trim();
  if (!message) return;

  if (!prefill) input.value = '';
  addAIMessage('user', message);
  showAITyping(true);

  try {
    const data = await api('POST', '/ai/chat', {
      message,
      sessionId: aiChatSessionId
    });
    aiChatSessionId = data.sessionId;
    if (data.cart) {
      syncCartState(data.cart);
    }
    showAITyping(false);
    addAIMessage('assistant', data.response, data.recommendations || null, data.comparison || null);
  } catch (err) {
    showAITyping(false);
    addAIMessage('assistant', `Sorry, I encountered an error: ${err.message}. Please try again.`);
  }
}

function addAIMessage(role, content, recommendations = null, comparison = null) {
  aiChatHistory.push({ role, content, timestamp: Date.now(), recommendations, comparison });
  renderAIChatHistory();
  scrollAIChatToBottom();
}

function formatChatMarkdown(text) {
  let html = escapeHtml(text || '');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/\n/g, '<br>');
  return html;
}

function renderAIChatHistory() {
  const container = document.getElementById('aiChatMessages');
  container.innerHTML = aiChatHistory.map(msg => {
    const time = new Date(msg.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const isUser = msg.role === 'user';
    return `
      <div class="ai-message ${isUser ? 'user' : 'assistant'}">
        <div class="msg-avatar">${isUser ? '👤' : '🤖'}</div>
        <div class="msg-content">
          <div class="msg-text">${isUser ? escapeHtml(msg.content) : formatChatMarkdown(msg.content)}</div>
          ${msg.recommendations && msg.recommendations.length > 0 && !isUser ? renderRecommendationCards(msg.recommendations) : ''}
          <div class="msg-time">${time}</div>
        </div>
      </div>
    `;
  }).join('');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text == null ? '' : String(text);
  return div.innerHTML;
}

function renderRecommendationCards(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return `<div class="ai-rec-list">${items.slice(0, 3).map(item => {
    const itemId = item._id || item.id || item.itemCode;
    const compareRef = item.itemCode || item._id || item.id;
    const safeName = (item.name || '').replace(/'/g, "\\'");
    return `<div class="ai-rec-card">
      <div>
        <strong>${escapeHtml(item.name)}</strong> · ₹${item.price}
        <div style="color:var(--ink4);font-size:10.5px">${item.caloriesKcal ?? 'N/A'} kcal · ${item.proteinGrams ?? 'N/A'}g protein · ${escapeHtml(item.outletName || '')}</div>
      </div>
      <div style="display:flex;gap:4px">
        <button onclick="addToCartFromDiscovery('${item.outletId}','${itemId}','${safeName}',${item.price})">+ Add</button>
        <button onclick="toggleCompareItem('${compareRef}','${safeName}')">Compare</button>
      </div>
    </div>`;
  }).join('')}</div>`;
}

// ═══════════════ SMART MEAL INTELLIGENCE ═══════════════
const smiState = {
  goal: 'high_protein',
  compareRefs: [],
  lastRecommendations: []
};

function initSmartMealIntelligence() {
  populateCompareDropdown();
  populateMlDishDropdown();
  if (smiState.lastRecommendations.length === 0) {
    runSmartMealFinder();
  }
}

function populateMlDishDropdown() {
  const select = document.getElementById('mlDishSelect');
  if (!select) return;
  select.innerHTML = `<option value="">Pick a campus dish (optional)...</option>` +
    allMenuItems.map(item => {
      const ref = item.itemCode || item.id;
      return `<option value="${ref}">${escapeHtml(item.n)} (${escapeHtml(item.outletName)})</option>`;
    }).join('');
}

function onMlMacroInputEdit() {
  const sel = document.getElementById('mlDishSelect');
  if (sel && sel.value) sel.value = '';
}

function loadDishIntoMlPredictor() {
  const ref = document.getElementById('mlDishSelect')?.value;
  if (!ref) return;
  const item = allMenuItems.find(i => (i.itemCode || i.id) === ref);
  if (item) {
    const serv = item.servingSizeGrams || 100;
    const f = 100 / serv;
    document.getElementById('mlProt').value = item.proteinGrams != null ? (item.proteinGrams * f).toFixed(1) : 0;
    document.getElementById('mlCarb').value = item.carbohydratesGrams != null ? (item.carbohydratesGrams * f).toFixed(1) : 0;
    document.getElementById('mlFat').value = item.fatGrams != null ? (item.fatGrams * f).toFixed(1) : 0;
    document.getElementById('mlFib').value = item.fiberGrams != null ? (item.fiberGrams * f).toFixed(1) : 0;
    document.getElementById('mlServ').value = serv;
  }
  runMlPrediction(ref);
}

async function runMlPrediction(itemRefOverride = null) {
  const out = document.getElementById('mlPredictionResult');
  if (!out) return;

  const selectedRef = itemRefOverride !== null ? itemRefOverride : (document.getElementById('mlDishSelect')?.value || '');
  const customServ = Number(document.getElementById('mlServ')?.value || 100);
  const payload = selectedRef
    ? { itemRef: selectedRef, servingSizeGrams: customServ }
    : {
        protein: Number(document.getElementById('mlProt').value || 0),
        carbs: Number(document.getElementById('mlCarb').value || 0),
        fat: Number(document.getElementById('mlFat').value || 0),
        fiber: document.getElementById('mlFib').value !== '' ? Number(document.getElementById('mlFib').value) : null,
        servingSizeGrams: customServ
      };

  out.className = '';
  out.innerHTML = `<div style="padding:14px;text-align:center;color:var(--ink4)">Running Nutrition Intelligence &amp; KNN similarity...</div>`;

  try {
    const data = await api('POST', '/ml/predict', payload);
    const pred = data.prediction;
    const cat = pred.categoryPrediction;
    const cal = pred.calorieEstimation;
    const db = data.databaseNutrition;
    const scaled = pred.servingScaledInput || {};
    const p100 = scaled.per100g || {};
    const pServ = scaled.perServing || {};
    const share = pred.macroEnergyShare || { proteinPct: 0, carbsPct: 0, fatPct: 0 };
    const simHf = (pred.similarFoods || []).slice(0, 4);
    const simKat = pred.similarCookedReferences || [];
    const matchedItem = selectedRef ? allMenuItems.find(i => (i.itemCode || i.id) === selectedRef) : null;

    const topChips = (cat.topProbabilities || [])
      .map((p, idx) => `<span class="ml-prob-chip ${idx === 0 ? 'top' : ''}">${escapeHtml(p.category)} ${(p.probability * 100).toFixed(1)}%</span>`)
      .join('');

    const rightCardHtml = db
      ? `<div class="ml-result-card">
          <span class="ml-badge db">Restaurant Database Record</span>
          <div class="ml-kpi-headline">${escapeHtml(db.name)}</div>
          <div style="font-size:11.5px;color:var(--ink3)">${escapeHtml(db.outletName)} · ${escapeHtml(db.category)}</div>
          <div class="ml-db-stats">
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">Price</div><div class="ml-db-stat-val">₹${db.price}</div></div>
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">DB Serving (${db.servingSizeGrams}g)</div><div class="ml-db-stat-val">${db.caloriesKcal ?? 'N/A'} kcal</div></div>
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">Protein / Carbs</div><div class="ml-db-stat-val">${db.proteinGrams ?? 'N/A'}g P · ${db.carbohydratesGrams ?? 'N/A'}g C</div></div>
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">Fat / Fibre</div><div class="ml-db-stat-val">${db.fatGrams ?? 'N/A'}g F · ${db.fiberGrams ?? 'N/A'}g Fib</div></div>
          </div>
          <div class="ml-card-footer">
            <span>${escapeHtml(db.nutritionConfidence)} (${escapeHtml(db.nutritionSource || 'recipe_calculated')})</span>
            ${matchedItem ? `<button class="ml-quick-add" onclick="addToCartFromDiscovery('${matchedItem.outletId}','${matchedItem.id}','${matchedItem.n.replace(/'/g, "\\'")}',${matchedItem.p})">+ Add ₹${matchedItem.p}</button>` : ''}
          </div>
        </div>`
      : `<div class="ml-result-card">
          <span class="ml-badge db">Custom Per-100g Input</span>
          <div class="ml-kpi-headline">Custom Macro Profile</div>
          <div style="font-size:11.5px;color:var(--ink3)">Evaluated directly at ${cal.servingSizeGrams}g serving size.</div>
          <div class="ml-db-stats">
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">Input Protein</div><div class="ml-db-stat-val">${p100.protein}g / 100g</div></div>
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">Input Carbs</div><div class="ml-db-stat-val">${p100.carbs}g / 100g</div></div>
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">Input Fat</div><div class="ml-db-stat-val">${p100.fat}g / 100g</div></div>
            <div class="ml-db-stat"><div class="ml-db-stat-lbl">Input Fibre</div><div class="ml-db-stat-val">${p100.fiber ?? 'Imputed'}g / 100g</div></div>
          </div>
          <div class="ml-card-footer"><span>Pick any campus dish above to compare against DB nutrition</span></div>
        </div>`;

    out.innerHTML = `
      <div class="ml-result-grid">
        <div class="ml-result-card">
          <span class="ml-badge pred">Model Prediction (ML)</span>
          <div class="ml-kpi-headline">${escapeHtml(cat.predictedCategory)}</div>
          <div class="ml-prob-chips">${topChips}</div>
          ${cat.lowConfidenceWarning ? `<div class="ml-warn-box"><strong>Low class separation (${(cat.topProbability * 100).toFixed(1)}%):</strong> Macro ratios overlap across dishes; treat as a broad nutritional cluster, not veg/non-veg truth.</div>` : ''}
          <div class="ml-card-footer">
            <span>${escapeHtml(cat.modelName)} · Acc ${(cat.evaluationMetrics.accuracy * 100).toFixed(2)}% · Macro F1 ${cat.evaluationMetrics.macro_f1}</span>
          </div>
        </div>

        <div class="ml-result-card">
          <span class="ml-badge pred">Calorie Estimation &amp; Serving Scaler</span>
          <div class="ml-kpi-headline">${cal.predictedCaloriesPerServing} kcal <span style="font-size:12.5px;font-weight:500;color:var(--ink3)">/ ${cal.servingSizeGrams}g (${cal.predictedCaloriesPer100g} / 100g)</span></div>
          <div style="font-size:11.5px;color:var(--ink3)"><strong>Atwater (4P+4C+9F):</strong> ${cal.atwaterFormulaPer100g} kcal/100g (${cal.atwaterFormulaPerServing} kcal / ${cal.servingSizeGrams}g)</div>
          <div class="macro-share-bar" title="Energy split: Protein ${share.proteinPct}% | Carbs ${share.carbsPct}% | Fat ${share.fatPct}%">
            <div class="ms-p" style="width:${share.proteinPct}%"></div>
            <div class="ms-c" style="width:${share.carbsPct}%"></div>
            <div class="ms-f" style="width:${share.fatPct}%"></div>
          </div>
          <div class="ml-macro-legend">
            <span><i class="ml-dot p"></i>Protein ${share.proteinPct}%</span>
            <span><i class="ml-dot c"></i>Carbs ${share.carbsPct}%</span>
            <span><i class="ml-dot f"></i>Fat ${share.fatPct}%</span>
          </div>
          <div style="font-size:11.5px;color:var(--ink2)"><strong>Scaled (${cal.servingSizeGrams}g):</strong> ${pServ.protein ?? p100.protein}g P · ${pServ.carbs ?? p100.carbs}g C · ${pServ.fat ?? p100.fat}g F · ${pServ.fiber ?? 'N/A'}g Fibre</div>
          <div class="ml-card-footer">
            <span>${escapeHtml(cal.modelName)} · MAE ${cal.evaluationMetrics.mae} · RMSE ${cal.evaluationMetrics.rmse} · R² ${cal.evaluationMetrics.r2}</span>
          </div>
        </div>

        ${rightCardHtml}
      </div>

      ${simHf.length > 0 ? `<div class="sim-food-section">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <strong style="font-size:13px">🔍 Nutritionally Similar Foods (KNN Cosine Similarity · HF 5K)</strong>
          <span style="font-size:11px;color:var(--ink4)">Top 4 per-100g cosine matches</span>
        </div>
        <div class="sim-food-grid">${simHf.map(s => `
          <div class="sim-food-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
              <span class="sim-food-title" title="${escapeHtml(s.name)}">${escapeHtml(s.name)}</span>
              <span style="color:var(--teal);font-weight:700;flex-shrink:0">${(s.similarityScore * 100).toFixed(0)}%</span>
            </div>
            <div style="color:var(--ink4);font-size:10.5px">${escapeHtml(s.category)} · ${escapeHtml(s.diet)}</div>
            <div style="margin-top:auto;padding-top:4px;font-weight:500">${s.calories_kcal_per_100g} kcal · ${s.protein_g_per_100g}g P · ${s.carbs_g_per_100g}g C · ${s.fat_g_per_100g}g F</div>
          </div>`).join('')}
        </div>
        ${simKat.length > 0 ? `<div class="katori-strip"><strong>Katori Cooked Refs (CC BY 4.0):</strong>${simKat.map(k => `<span class="katori-pill">${escapeHtml(k.dish)} (${escapeHtml(k.preparation)}): ${k.kcal_per_100g} kcal · ${k.protein_g_per_100g}g P/100g</span>`).join('')}</div>` : ''}
      </div>` : ''}
    `;
  } catch (err) {
    out.className = 'smi-compare-empty';
    out.textContent = `ML prediction error: ${err.message}`;
  }
}

function populateCompareDropdown() {
  const select = document.getElementById('smiCompareSelect');
  if (!select) return;
  const current = select.value;
  select.innerHTML = `<option value="">+ Quick add dish to compare...</option>` +
    allMenuItems.map(item => {
      const ref = item.itemCode || item.id;
      return `<option value="${ref}">${escapeHtml(item.n)} (${escapeHtml(item.outletName)} — ₹${item.p})</option>`;
    }).join('');
  if (current) select.value = current;
}

function setSmiGoal(goal) {
  smiState.goal = goal;
  document.querySelectorAll('#smiGoalPills .filter-chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.goal === goal);
  });
  runSmartMealFinder();
}

function resetSmartMealFinder() {
  smiState.goal = 'high_protein';
  document.getElementById('smiVegOnly').checked = false;
  document.getElementById('smiMaxCalories').value = '';
  document.getElementById('smiMaxBudget').value = '';
  setSmiGoal('high_protein');
}

async function runSmartMealFinder() {
  const grid = document.getElementById('smiResultsGrid');
  const banner = document.getElementById('smiExplanationText');
  if (!grid || !banner) return;

  const vegOnly = document.getElementById('smiVegOnly')?.checked || false;
  const maxCalVal = document.getElementById('smiMaxCalories')?.value;
  const maxBudVal = document.getElementById('smiMaxBudget')?.value;

  const payload = {
    goal: smiState.goal,
    availabilityRequired: true,
    limit: 6
  };
  if (vegOnly) {
    payload.dietaryType = ['vegetarian'];
    payload.requireVerifiedIngredients = true;
  }
  if (maxCalVal && Number(maxCalVal) > 0) {
    payload.maxCalories = Number(maxCalVal);
    payload.strictCalories = true;
  }
  if (maxBudVal && Number(maxBudVal) > 0) {
    payload.maxBudget = Number(maxBudVal);
  }

  grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:20px;color:var(--ink4)">Analyzing live campus menu &amp; nutrition records...</div>`;

  try {
    const data = await api('POST', '/ai/recommendations', payload);
    const recs = data.recommendations || [];
    smiState.lastRecommendations = recs;

    const goalLabels = {
      high_protein: 'protein content & protein-per-rupee value',
      lower_calorie: 'lowest calorie density',
      balanced: 'balanced calories, protein, carbs & moderate fat',
      budget_friendly: 'lowest price & value for money'
    };
    let summary = `Ranked ${data.totalMatches} live menu item(s) by <strong>${goalLabels[smiState.goal] || 'match score'}</strong>`;
    if (payload.maxCalories) summary += ` · capped at ≤ ${payload.maxCalories} kcal`;
    if (payload.maxBudget) summary += ` · within ₹${payload.maxBudget}`;
    if (vegOnly) summary += ` · vegetarian (ingredient-checked)`;
    if (data.skippedForMissingCalories > 0) {
      summary += `<br><span style="color:#9a5b00">Note: ${data.skippedForMissingCalories} item(s) excluded because calorie data is missing.</span>`;
    }
    summary += `<br><span style="font-size:11px;color:var(--ink4)">Informational nutrition guidance only — not medical advice. Verify allergens directly with outlet staff.</span>`;
    banner.innerHTML = summary;

    if (recs.length === 0) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:24px;background:var(--parchment);border-radius:10px;color:var(--ink3)">No in-stock menu items match all selected limits. Try increasing your calorie cap or budget.</div>`;
      return;
    }

    grid.innerHTML = recs.map((item, idx) => renderSmartMealCard(item, idx + 1)).join('');
  } catch (err) {
    banner.textContent = `Could not load Smart Meal recommendations: ${err.message}`;
    grid.innerHTML = '';
  }
}

function renderSmartMealCard(item, rank) {
  const isVeg = ['vegetarian', 'vegan'].includes(item.dietaryType);
  const itemId = item.itemCode || item._id || item.id;
  const safeName = (item.name || '').replace(/'/g, "\\'");
  const isComparing = smiState.compareRefs.includes(itemId);

  const calChip = item.caloriesKcal != null
    ? `<span class="smi-macro-chip">${item.caloriesKcal} kcal</span>`
    : `<span class="smi-macro-chip missing">Cal: N/A</span>`;
  const proChip = item.proteinGrams != null
    ? `<span class="smi-macro-chip">${item.proteinGrams}g Protein</span>`
    : `<span class="smi-macro-chip missing">Protein: N/A</span>`;
  const carbChip = item.carbohydratesGrams != null
    ? `<span class="smi-macro-chip">${item.carbohydratesGrams}g Carbs</span>`
    : `<span class="smi-macro-chip missing">Carbs: N/A</span>`;
  const fatChip = item.fatGrams != null
    ? `<span class="smi-macro-chip">${item.fatGrams}g Fat</span>`
    : `<span class="smi-macro-chip missing">Fat: N/A</span>`;

  return `<div class="smi-card">
    <div class="smi-card-top">
      <span class="smi-rank-badge">#${rank} Pick</span>
      <span class="smi-score-pill">Score: ${item.matchScore ?? 0}/100 · ${isVeg ? '🟢 Veg' : '🔴 Non-Veg'}</span>
    </div>
    <div>
      <div class="smi-card-title">${escapeHtml(item.name)}</div>
      <div class="smi-card-outlet">${escapeHtml(item.outletName)} · ${escapeHtml(item.category || '')}</div>
    </div>
    <div class="smi-macros">${calChip}${proChip}${carbChip}${fatChip}</div>
    <div class="smi-why"><strong>Why recommended:</strong> ${escapeHtml(item.explanation || '')}</div>
    <div class="smi-disclosure">${escapeHtml(item.nutritionDisclosure || item.nutritionConfidence || 'Unavailable')}</div>
    <div class="smi-card-footer">
      <div class="dc-price">₹${item.price}</div>
      <div class="smi-card-btns">
        <button class="btn-smi-compare ${isComparing ? 'active' : ''}" onclick="toggleCompareItem('${itemId}','${safeName}')">${isComparing ? '✓ Comparing' : '+ Compare'}</button>
        <button class="dc-add" onclick="addToCartFromDiscovery('${item.outletId}','${itemId}','${safeName}',${item.price})" title="Add to cart">+</button>
      </div>
    </div>
  </div>`;
}

function toggleCompareItem(itemRef, label = '') {
  const idx = smiState.compareRefs.indexOf(itemRef);
  if (idx !== -1) {
    smiState.compareRefs.splice(idx, 1);
  } else {
    if (smiState.compareRefs.length >= 3) {
      toast('You can compare up to 3 meals at a time');
      return;
    }
    smiState.compareRefs.push(itemRef);
  }
  updateCompareSelectionUI();
  runComparison();
}

function addCompareFromSelect() {
  const select = document.getElementById('smiCompareSelect');
  if (!select || !select.value) return;
  const val = select.value;
  select.value = '';
  if (!smiState.compareRefs.includes(val)) {
    toggleCompareItem(val);
  }
}

function clearCompareItems() {
  smiState.compareRefs = [];
  updateCompareSelectionUI();
  const body = document.getElementById('smiCompareBody');
  if (body) {
    body.className = 'smi-compare-empty';
    body.innerHTML = 'Select 2 or 3 dishes to compare Calories, Protein, Carbs, Fat, Price, and Ingredients.';
  }
}

function updateCompareSelectionUI() {
  const countEl = document.getElementById('smiCompareCount');
  if (countEl) countEl.textContent = `(${smiState.compareRefs.length}/3 selected)`;
  if (smiState.lastRecommendations.length > 0) {
    const grid = document.getElementById('smiResultsGrid');
    if (grid) {
      grid.innerHTML = smiState.lastRecommendations.map((item, idx) => renderSmartMealCard(item, idx + 1)).join('');
    }
  }
}

async function runComparison() {
  const body = document.getElementById('smiCompareBody');
  if (!body) return;

  if (smiState.compareRefs.length === 0) {
    clearCompareItems();
    return;
  }

  if (smiState.compareRefs.length === 1) {
    body.className = 'smi-compare-empty';
    body.innerHTML = `1 dish selected. Pick 1 or 2 more dishes to view side-by-side comparison.`;
    return;
  }

  body.className = '';
  body.innerHTML = `<div style="padding:14px;text-align:center;color:var(--ink4)">Comparing selected meals...</div>`;

  try {
    const data = await api('POST', '/ai/compare', { items: smiState.compareRefs });
    const cmp = data.comparison;
    const items = cmp.items || [];

    const headers = items.map(i => `<th>${escapeHtml(i.name)}<br><span style="font-weight:400;font-size:11px;color:var(--ink4)">${escapeHtml(i.outletName)}</span></th>`).join('');
    const row = (label, fn) => `<tr><th>${label}</th>${items.map(i => `<td>${fn(i)}</td>`).join('')}</tr>`;

    body.innerHTML = `
      <div class="smi-compare-table-wrap">
        <table class="smi-compare-table">
          <thead><tr><th>Metric</th>${headers}</tr></thead>
          <tbody>
            ${row('Price', i => `<strong>₹${i.price}</strong>`)}
            ${row('Serving Size', i => i.servingSizeGrams != null ? `${i.servingSizeGrams}g` : '<span style="color:#9a5b00">N/A</span>')}
            ${row('Calories', i => i.caloriesKcal != null ? `${i.caloriesKcal} kcal` : '<span style="color:#9a5b00">N/A</span>')}
            ${row('Protein', i => i.proteinGrams != null ? `<strong>${i.proteinGrams}g</strong>${i.proteinPer100Rs ? ` <span style="color:var(--ink4);font-size:11px">(${i.proteinPer100Rs}g/₹100)</span>` : ''}` : '<span style="color:#9a5b00">N/A</span>')}
            ${row('Carbohydrates', i => i.carbohydratesGrams != null ? `${i.carbohydratesGrams}g` : '<span style="color:#9a5b00">N/A</span>')}
            ${row('Fat', i => i.fatGrams != null ? `${i.fatGrams}g` : '<span style="color:#9a5b00">N/A</span>')}
            ${row('Fibre', i => i.fiberGrams != null ? `${i.fiberGrams}g` : '<span style="color:#9a5b00">N/A</span>')}
            ${row('Ingredients', i => i.ingredients && i.ingredients.length > 0 ? escapeHtml(i.ingredients.join(', ')) : '<span style="color:#9a5b00">Not listed</span>')}
            ${row('Data Status', i => `<span style="font-size:11px;color:var(--ink4)">${escapeHtml(i.nutritionDisclosure)}</span>`)}
          </tbody>
        </table>
      </div>
      ${cmp.summaryText ? `<div class="smi-compare-summary">💡 <strong>Comparison Summary:</strong> ${escapeHtml(cmp.summaryText)}</div>` : ''}
    `;
  } catch (err) {
    body.className = 'smi-compare-empty';
    body.textContent = `Comparison failed: ${err.message}`;
  }
}

function showAITyping(show) {
  document.getElementById('aiTypingIndicator').style.display = show ? 'flex' : 'none';
  document.getElementById('aiSendBtn').disabled = show;
  if (show) scrollAIChatToBottom();
}

function scrollAIChatToBottom() {
  const container = document.getElementById('aiChatMessages');
  container.scrollTop = container.scrollHeight;
}

function clearAIChat() {
  aiChatHistory = [];
  aiChatSessionId = null;
  renderAIChatHistory();
  addAIMessage('assistant', `Chat cleared! How can I help you find your next meal? 🍽️`);
}

// ═══════════════ NUTRITION SUMMARY ═══════════════
async function openNutritionSummary() {
  openModal('nutritionSummaryModal');
  await loadNutritionSummary('today');
}

async function loadNutritionSummary(period) {
  nutritionPeriod = period;
  try {
    const data = await api('GET', `/analytics/nutrition/summary?period=${period}`);
    renderNutritionSummary(data.summary);
  } catch (err) {
    console.error(err);
    toast('Failed to load nutrition summary');
  }
}

function switchNutritionPeriod(period) {
  document.querySelectorAll('.nut-tab').forEach(el =>
    el.classList.toggle('on', el.dataset.period === period)
  );
  loadNutritionSummary(period);
}

function renderNutritionSummary(summary) {
  if (!summary) {
    document.getElementById('nutritionStatsGrid').innerHTML = `
      <div class="nut-stat"><div class="nut-value">—</div><div class="nut-label">Calories</div></div>
      <div class="nut-stat"><div class="nut-value">—</div><div class="nut-label">Protein</div></div>
      <div class="nut-stat"><div class="nut-value">—</div><div class="nut-label">Carbs</div></div>
      <div class="nut-stat"><div class="nut-value">—</div><div class="nut-label">Fat</div></div>
    `;
    document.getElementById('mostOrderedFood').textContent = '—';
    document.getElementById('favoriteOutlet').textContent = '—';
    document.getElementById('totalOrdersCount').textContent = '—';
    document.getElementById('nutritionOrderHistory').innerHTML = '<p style="text-align:center;color:var(--ink4);padding:20px">No order data available</p>';
    return;
  }

  document.getElementById('nutritionStatsGrid').innerHTML = `
    <div class="nut-stat">
      <div class="nut-value">${summary.totalCalories || 0}</div>
      <div class="nut-label">Calories <span class="nut-unit">kcal</span></div>
    </div>
    <div class="nut-stat">
      <div class="nut-value">${summary.totalProtein || 0}</div>
      <div class="nut-label">Protein <span class="nut-unit">g</span></div>
    </div>
    <div class="nut-stat">
      <div class="nut-value">${summary.totalCarbs || 0}</div>
      <div class="nut-label">Carbs <span class="nut-unit">g</span></div>
    </div>
    <div class="nut-stat">
      <div class="nut-value">${summary.totalFat || 0}</div>
      <div class="nut-label">Fat <span class="nut-unit">g</span></div>
    </div>
  `;

  document.getElementById('mostOrderedFood').textContent = summary.mostOrderedFood || '—';
  document.getElementById('favoriteOutlet').textContent = summary.favoriteOutlet || '—';
  document.getElementById('totalOrdersCount').textContent = summary.totalOrders || 0;

  if (summary.orderHistory && summary.orderHistory.length > 0) {
    document.getElementById('nutritionOrderHistory').innerHTML = summary.orderHistory.map(order => `
      <div class="nut-order-item">
        <div class="nut-order-info">
          <div class="nut-order-name">${order.name}</div>
          <div class="nut-order-outlet">${order.outletName} • ${new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>
          <div class="nut-order-nutrition">
            ${order.caloriesKcal ? `${order.caloriesKcal} kcal` : ''}
            ${order.proteinGrams ? `· ${order.proteinGrams}g protein` : ''}
          </div>
        </div>
        <div class="nut-order-price">₹${order.total}</div>
      </div>
    `).join('');
  } else {
    document.getElementById('nutritionOrderHistory').innerHTML = '<p style="text-align:center;color:var(--ink4);padding:20px">No orders in this period</p>';
  }
}

// Add nutrition summary button to hero stats
function addNutritionSummaryButton() {
  const heroStats = document.querySelector('.hh-stats');
  if (heroStats && !document.getElementById('btnNutritionSummary')) {
    const btn = document.createElement('div');
    btn.className = 'hstat';
    btn.innerHTML = `
      <div class="hstat-n" style="cursor:pointer" onclick="openNutritionSummary()" title="View Nutrition Summary">📊</div>
      <div class="hstat-l">Nutrition</div>
    `;
    heroStats.appendChild(btn);
  }
}

// Call this after login
// Add to loginStudent and registerStudent functions

// ═══════════════ HELM SCROLL ═══════════════
window.addEventListener('scroll', () => {
  const g = document.getElementById('homeHelmG');
  if (g) { g.style.animation = 'none'; g.style.transform = `rotate(${window.scrollY * 0.3}deg)`; }
}, { passive: true });

// ═══════════════ SCROLL SPY ═══════════════
document.getElementById('outletMenu')?.addEventListener('scroll', () => {
  const sections = document.querySelectorAll('.menu-cat-section');
  let current = '';
  sections.forEach(s => { if (s.offsetTop <= outletMenu.scrollTop + 80) current = s.id.replace('sec-', ''); });
  document.querySelectorAll('.os-cat').forEach(el => el.classList.toggle('on', el.textContent === current));
});