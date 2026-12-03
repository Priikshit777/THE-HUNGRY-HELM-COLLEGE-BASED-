# Hungry Helm — Final Engineering Audit Report

**Date:** 2026-11-26  
**Scope:** Full-Stack Product Engineering Overhaul (`frontend/`, `backend/`, `ml/`, `tests/`, MongoDB Seed & Cart/Order Persistence)  
**Pre-Overhaul Backup:** `backups/backup_pre_overhaul.json` (11 outlets, 15 users, 0 orders)

---

## 1. Executive Summary

A full engineering audit of **The Hungry Helm** identified structural defects across frontend rendering, session/cart persistence, database integrity, ML serving architecture, chatbot state management, and outlet visualization. Each defect was repaired without breaking existing student/staff authentication, menu browsing, or payment workflows, and verified end-to-end via automated Jest suites and multi-viewport Playwright browser verification.

---

## 2. Critical Defects Found & Repaired

### 2.1 Broken Functionality & Architecture Bugs

| # | Area | Defect Found | Root Cause | Resolution | Verification |
|---|---|---|---|---|---|
| 1 | Login/Dashboard Stacking (`frontend/index.html`, `frontend/styles.css`) | `#loginPage` remained rendered (`display: grid`) even after authenticating or reloading an active student session | `<div id="loginPage" class="page active" style="display:grid">` inline style and `#loginPage{display:grid}` overrode `.page{display:none}` specificity | Removed inline `style="display:grid"` from `#loginPage` and kept `display:grid` strictly on `#loginPage.active` | Verified `getComputedStyle(#loginPage).display === 'none'` on reload in Playwright |
| 2 | Campus Food Chart Collisions (`frontend/index.html`, `frontend/styles.css`, `frontend/script.js`) | Outlet markers overlapped visually and omitted/crowded the expanded 11-outlet lineup | Static CSS-positioned map markers did not scale to 11 outlets across viewports | Replaced marker overlay with a responsive CSS Grid **Campus Port Hub** (`#chartPorts`, `.ports-hub-grid`) with search/open-status filtering and working **Quick Preview** (`#portDrawer`) + **Full Menu** actions | Verified all 11 `.port-card` elements render with `0` bounding-box overlaps at `1440×1000`, `768×1024`, and `375×812` |
| 3 | Student Session & Cart Volatility (`backend/models/User.js`, `backend/services/cartService.js`, `backend/routes/cart.js`, `frontend/script.js`) | Reloading the page wiped student UI state (`authToken` lived only in JS memory), and cart state existed only in ephemeral/inconsistent `localStorage` | No server-backed persistent `User.cart` schema or `/api/cart` sync endpoint; missing `hh_student_auth` restoration on load | Added MongoDB `User.cart` schema + `/api/cart` CRUD API (`GET /api/cart`, `POST /api/cart/add`, `PATCH /api/cart/item`, `DELETE /api/cart/item/:id`, `DELETE /api/cart`), multi-outlet `409` conflict guard + replacement flow (`#cartConflictModal`), global slide-over drawer (`#globalCartDrawer`), floating cart pill (`#floatingCartBtn`), and `/api/auth/me` session restoration | Verified persistence across full `page.reload()`, Jest cart conflict/checkout suite, and Playwright Cash-at-Counter checkout clearing cart to `0` |
| 4 | Menu Item Lookup & `ReferenceError` (`frontend/script.js`, `backend/controllers/orderController.js`) | `renderSuggestedPrompts` crashed if undefined; string `itemCode` (e.g., `mb2`) was stripped in `mapOutlet`; order placement could fail when resolving MongoDB subdoc vs string codes | Incomplete checkout ID resolution and missing prompt renderer | Preserved `itemCode` in `mapOutlet`, added `renderSuggestedPrompts`, and updated `orderController.js` checkout lookup to resolve both `_id` and `itemCode` while auto-clearing `User.cart` | Verified checkout works from UI Outlet Menu, Chatbot, Global Cart Drawer, and Jest specs |
| 5 | ML Subprocess Bottleneck & Fragile Python Discovery (`backend/services/mlService.js`, `backend/server.js`, `ml/src/ml_server.py`) | Per-request `spawn('python3', ...)` reloaded 15 MB+ joblib artifacts on every prediction, leaked/stalled stdout pipes in background mode, and failed Jest `fetch()` calls under Node v26 (`setTypeOfService EINVAL`) | No persistent ML worker; `undici` bug on loopback `fetch` inside Jest | Deployed persistent HTTP ML server (`ml/src/ml_server.py` on `127.0.0.1:5002`, `/health`, `/info`, `/predict`, `/similar`) warmed at Express startup, replaced `fetch()` with Node `http.request`, prioritized `/opt/homebrew/bin/python3`, drained stdout, and resolved SIGTERM hang cleanly | `GET /api/ml/health` returns `modelsLoaded: true`; Jest + Playwright confirm live inference & KNN retrieval |
| 6 | Menu Data Inconsistencies (`backend/config/seed.js`, `backend/config/newOutletsSeed.js`) | `House of Chow` Fried Rice & `Snapeats` Club Sandwich had `isVeg: true` alongside `dietaryType: 'egg'`; new outlet casing differed (`BURRITTO BROS`, `Big Bear Bites`, etc.) | Manual seed inconsistencies | Standardized exact outlet names (`THE MOMO BOX`, `B2B`, `Big Bear Bites`, `The Coffee Vault`, `Burritto Bros`, `EggsPert`), synchronized `isVeg` against `['vegetarian', 'vegan']`, and added `servingSizeGrams`, `fiberGrams`, and recipe estimation metadata across all 97 items | Passed automated Jest data-integrity assertions across all 11 outlets / 97 items |
| 7 | Mobile Topbar & Horizontal Overflow (`frontend/styles.css`) | At `375×812`, `.tb-name` wrapped/overlapped `Cart (0)`, `.port-drawer` ghosted inside `.chart-wrap`, and off-canvas `.cart-panel` added `+300px` to `scrollWidth` (`675px` mobile, `1068px` tablet) | Missing `overflow-x: hidden` on `html`, missing `visibility: hidden` on closed drawers, uncondensed mobile `.topbar` typography | Added `html{overflow-x:hidden}`, condensed mobile `.topbar` (`max-width:480px`), and hid closed `.port-drawer` & `.cart-panel` (`visibility:hidden; pointer-events:none`) | Verified `scrollWidth === innerWidth` across `1440×1000`, `768×1024`, and `375×812` on Home, ML/Discovery, and Outlet Menu views |

---

## 3. Chatbot, Nutrition & Security Hardening

1. **Conversational Memory & Cart Actions (`backend/services/ai/conversationManager.js`, `backend/routes/ai.js`):** Added per-session memory (`lastRecommendations`, `lastDiscussedDish`, `pendingCartConflict`) with `.unref()` timer cleanup, enabling multi-turn follow-ups (`"Which one is cheapest?"`), serving scaling (`"two servings"`), drink pairing, cross-outlet alternatives, highest-protein dish/outlet lookup, best protein-per-rupee ranking, real cart mutation (`add`/`remove`/`clear`/`show`), multi-outlet replacement confirmation, and checkout confirmation gating.
2. **Nutrition UI Transparency (`frontend/script.js`, `frontend/index.html`):** `#mlPredictorPanel` explicitly separates **MODEL PREDICTION (ML)**, **CALORIE ESTIMATION & SERVING SCALER** (comparing LinearRegression vs `4P + 4C + 9F` Atwater baseline + macro energy shares + gram scaler), **RESTAURANT DATABASE RECORD** (never overwritten by ML), and **KNN Similar Foods** (5 HF 5K matches + 3 Katori cooked matches).
3. **Chatbot Fallback Mode Disclosure:** UI displays an explicit status pill noting **Deterministic Fallback Mode (database & ML grounded · no external LLM key)** whenever external LLM keys are not configured.
4. **Input Validation & Security:** All `/api/ml/*` inputs validate finite bounded numbers (returning HTTP `400` on out-of-range/invalid/missing-macro inputs); `/api/cart/*` and cart-mutating `/api/ai/chat` calls operate under student JWT context (`req.user`).

---

## 4. Known Remaining Operational Constraints

- **Nutrition Basis:** Campus menu nutrition values (`97/97` items) carry `nutritionConfidence: 'Estimated'` (computed from documented recipe assumptions) rather than laboratory calorimetry (`Verified`).
- **Rate Limiting:** Auth endpoints intentionally enforce `express-rate-limit`; high-frequency reloads during rapid manual QA can trigger `429` if repeated tightly within a window.
- **Google Drive CloudStorage I/O:** Running Python virtual environments or Node `node_modules` inside macOS Google Drive CloudStorage paths can stall; runtime execution uses local APFS dependencies (`/opt/homebrew/bin/python3`, `/tmp/pydeps`, `/tmp/hungry_backend`, `/tmp/mongod`) while reading/writing repository source and artifacts cleanly.
