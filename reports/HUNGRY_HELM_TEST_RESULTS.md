# Hungry Helm — Automated & Browser Test Results

**Verification Date:** 2026-11-26  
**Stack Tested:** Node.js Express (`:5001`), MongoDB (`127.0.0.1:27017`), Persistent Python ML Service (`:5002`), Static Frontend (`:5500`)

---

## 1. Backend Integration Test Suites (Jest + Supertest)

Command executed from `/tmp/hungry_backend` (synced cleanly from `backend/`):
```bash
ML_DIR="$(pwd)/ml" npx jest tests/overhaul-ml-cart-chat.test.js tests/ml-and-outlets.test.js tests/smart-meal-intelligence.test.js --runInBand --forceExit
```

**Summary:**
- **Test Suites:** **3 passed, 3 total**
- **Tests:** **18 passed, 18 total**
- **Snapshots:** 0 total
- **Total Time:** `24.471 s`

### Suite Breakdown

1. **`tests/overhaul-ml-cart-chat.test.js` (`11.76 s` — 7 tests passed)**
   - `1. Outlet & Menu Data Integrity`: All 11 outlets exist with exact expected names (`THE MOMO BOX`, `B2B`, `Big Bear Bites`, `The Coffee Vault`, `Burritto Bros`, `EggsPert`) and consistent `isVeg` / `dietaryType` + `servingSizeGrams > 0`.
   - `2. Persistent ML Service & Similar-Food KNN`:
     - `/api/ml/health` & `/api/ml/info` report `modelsLoaded: true`, `RandomForestClassifier`, `LinearRegression`, and `hf_knn_records: 2305`.
     - Paneer Momos (`mb2`, `380g`) prediction returns `isModelPrediction: true`, `databaseNutrition.isDatabaseValue: true`, `lowConfidenceWarning`, Atwater formula comparison, scaled macros (~`28g` protein), `5` HF similar foods, and `3` Katori cooked references.
     - Missing fiber is handled cleanly via pipeline median imputation; invalid/extreme inputs (`protein` out of `0..100`) return HTTP `400`.
     - Standalone `/api/ml/similar` returns cosine-similarity matches.
   - `3. Persistent Cart & Multi-Outlet Checkout`: Add item, increment duplicate, update qty, trigger multi-outlet `409` conflict, replace cart, place order checkout, and verify MongoDB cart clears.
   - `4. Intelligent Conversational Chatbot`: Retains context across turns, scales servings, mutates cart, and handles unknown & out-of-scope inputs.

2. **`tests/ml-and-outlets.test.js` (`7.572 s` — 4 tests passed)**
   - All 11 outlets (5 existing + 6 new) appear with custom menus.
   - Orders can be placed for new-outlet items (`BURRITTO BROS`).
   - ML info and prediction endpoints load artifacts cleanly.
   - Chatbot answers Phase 7 multi-outlet & ML metadata queries.

3. **`tests/smart-meal-intelligence.test.js` (`5.044 s` — 7 tests passed)**
   - Recommendations use real DB menu records and exact nutrition values.
   - Calorie limits exclude out-of-budget calories & disclose missing nutrition items.
   - Protein and budget rankings order results appropriately.
   - Comparison returns up to 3 items with macros, price, ingredients, and summary.
   - Chatbot handles high-protein, calorie limits, comparison, best protein/price, balanced dinner, and why-recommended.
   - Empty menus and missing nutrition disclosures handled cleanly; core outlets & ordering unaffected.

---

## 2. Live API & End-to-End Browser Verification (Playwright MCP)

### Live Health & Catalog Check
- `GET http://localhost:5001/api/ml/health` -> `{"success":true,"ok":true,"modelsLoaded":true,"modelVersion":"v2.0"}`
- `GET http://localhost:5001/api/outlets` -> `11` outlets, `97` menu items (`74` veg, `97` `Estimated`).

### Desktop `1440×1000` User Journeys
- **Campus Port Hub (`evidence/overhaul_1440_outlets_hub.png`):** Rendered all `11` `.port-card` elements with `0` overlapping bounding boxes, `#loginPage` hidden (`display: none`), and `scrollWidth: 1440 === innerWidth: 1440`.
- **ML Nutrition Intelligence ([overhaul_1440_nutrition_ml.png](file:///Users/prikshit/Library/CloudStorage/GoogleDrive-prikshittt777@gmail.com/My%20Drive/%F0%9F%92%BB%20Projects%20%28Reference%20%26%20Old%29/Personal%20%26%20Web%20Projects/Hungry%20Helm/evidence/overhaul_1440_nutrition_ml.png)):** Verified balanced 3-card KPI row (`263px` equal heights), color-coded macro energy bar + legend, database record quick-add button, manual macro edit auto-clearing `#mlDishSelect`, symmetrical 4-card HF 5K KNN row (no orphan 5th slot, while `/api/ml/predict` still returns `5` items), and Katori cooked reference pill strip (`scrollWidth: 1440 === innerWidth: 1440` desktop, `375 === 375` mobile).
- **Chatbot + Live Cart Sync (`evidence/overhaul_1440_chatbot_cart.png`):** Verified multi-turn sequence (`"Recommend a high-protein meal"` -> `"Which one is cheapest?"` -> `"Add two Paneer Momos to my cart"` -> `"Show my cart"`), updating `#floatingCartBtn` (`2 items · ₹200`) and `#tbCartBtn` (`Cart (2)`).
- **Cart Persistence, Drawer & Checkout (`evidence/overhaul_1440_cart_drawer.png`):** Reloaded full page (`page.reload()`), verified student session restored directly into `#homePage` with `#tbCartBtn` showing `Cart (2)`, opened `#globalCartDrawer`, completed **Proceed to Checkout -> Place Order -> Pay Cash at Counter**, and verified cart cleared to `Cart (0)`.
- **Multi-Outlet Conflict Guard:** Added `THE MOMO BOX` item via UI `.mc-add`, attempted adding `EggsPert` item via UI `.mc-add`, verified `#cartConflictModal` (`"Switch Outlet Cart?"`) appeared, clicked `#btnConfirmReplaceCart`, and confirmed cart replaced cleanly (`Cart (1)`).

### Tablet (`768×1024`) & Mobile (`375×812`) Responsive Checks
- `768×1024` Home Ports: `scrollWidth: 768 === innerWidth: 768`
- `768×1024` Outlet Menu (`EggsPert`): `scrollWidth: 768 === innerWidth: 768`
- `375×812` Home Ports (`evidence/overhaul_375_mobile.png`): `scrollWidth: 375 === innerWidth: 375`, `topbarNoOverlap: true` (`logoRight: 150 <= tbRightLeft: 168`), `portDrawerVisible: hidden`, `ports: 11`
- `375×812` ML / Discovery: `scrollWidth: 375 === innerWidth: 375`
- `375×812` Outlet Menu (`EggsPert`): `scrollWidth: 375 === innerWidth: 375`
- Final responsive verification pass logged `0` console errors and `0` failed network requests (`status >= 400`).

---

## 3. Evidence Artifacts Saved

- [overhaul_1440_outlets_hub.png](file:///Users/prikshit/Library/CloudStorage/GoogleDrive-prikshittt777@gmail.com/My%20Drive/%F0%9F%92%BB%20Projects%20%28Reference%20%26%20Old%29/Personal%20%26%20Web%20Projects/Hungry%20Helm/evidence/overhaul_1440_outlets_hub.png)
- [overhaul_1440_nutrition_ml.png](file:///Users/prikshit/Library/CloudStorage/GoogleDrive-prikshittt777@gmail.com/My%20Drive/%F0%9F%92%BB%20Projects%20%28Reference%20%26%20Old%29/Personal%20%26%20Web%20Projects/Hungry%20Helm/evidence/overhaul_1440_nutrition_ml.png)
- [overhaul_1440_chatbot_cart.png](file:///Users/prikshit/Library/CloudStorage/GoogleDrive-prikshittt777@gmail.com/My%20Drive/%F0%9F%92%BB%20Projects%20%28Reference%20%26%20Old%29/Personal%20%26%20Web%20Projects/Hungry%20Helm/evidence/overhaul_1440_chatbot_cart.png)
- [overhaul_1440_cart_drawer.png](file:///Users/prikshit/Library/CloudStorage/GoogleDrive-prikshittt777@gmail.com/My%20Drive/%F0%9F%92%BB%20Projects%20%28Reference%20%26%20Old%29/Personal%20%26%20Web%20Projects/Hungry%20Helm/evidence/overhaul_1440_cart_drawer.png)
- [overhaul_375_mobile.png](file:///Users/prikshit/Library/CloudStorage/GoogleDrive-prikshittt777@gmail.com/My%20Drive/%F0%9F%92%BB%20Projects%20%28Reference%20%26%20Old%29/Personal%20%26%20Web%20Projects/Hungry%20Helm/evidence/overhaul_375_mobile.png)
