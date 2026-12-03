# The Hungry Helm

> **An AI-powered campus food discovery, nutrition intelligence, and ordering platform for Bennett University**

![Version](https://img.shields.io/badge/version-2.1.0-teal)
![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen)
![Python](https://img.shields.io/badge/python-3.11%2B-blue)
![Tests](https://img.shields.io/badge/jest-18%2F18%20passing-success)

---

## Product Overview

**The Hungry Helm** transforms university food-court ordering into a fast, nutrition-aware, and transparent digital experience. Built for **Bennett University** (`@bennett.edu.in`), it unifies **11 campus outlets** and **97 curated menu items** with a conversational AI food assistant (**HELM AI**), a **Smart Meal Finder**, an **ML v2.0 Nutrition Intelligence microservice**, persistent single-outlet cart management, and a real-time **4-stage Staff Kitchen Display System (KDS)**.

### Problem Statement

Campus dining typically suffers from peak-hour counter queues, zero remote visibility into outlet wait times, and complete opacity around calories, macronutrients, allergens, and value-for-money across stalls. The Hungry Helm solves this with grounded database retrieval, tamper-proof server-side order verification, and live kitchen tracking.

---

## Core Features

### Campus Food Discovery & Ordering
- **Campus Port Hub (11 Outlets):** Collision-free responsive grid covering *Infinity Kitchens*, *House of Chow*, *Southern Stories*, *Snapeats*, *Hotspot*, *THE MOMO BOX*, *B2B*, *Big Bear Bites*, *The Coffee Vault*, *Burritto Bros*, and *EggsPert* with live Open/Busy/Closed badges and search filtering.
- **Persistent MongoDB Cart:** Synced to `User.cart` via `/api/cart` with cross-reload persistence, a Global Slide-Over Cart Drawer, a floating cart pill, and an HTTP `409` multi-outlet conflict confirmation guard.
- **Tamper-Proof Checkout & Tracking:** Server-side order total recalculation from MongoDB menu prices, Cash at Counter and 12-digit UPI UTR verification, and live 4-stage order tracking (`incoming → preparing → ready → completed`).

### HELM AI & Smart Meal Finder
- **Conversational Food Assistant (`HELM AI`):** Extracts natural-language constraints for taste (`spicy`, `crispy`, `sweet`), budget (`under ₹100`), calories (`below 500 kcal`), dietary rules (`vegetarian`, `vegan`, `egg`, `non_vegetarian`), allergens, serving scaling (`two servings`), and direct cart mutations (`Add two Paneer Momos to my cart`).
- **Session Context Memory:** Retains `lastRecommendations`, `lastDiscussedDish`, and `pendingCartConflict` across turns to handle follow-ups like `"Which one is cheapest?"` or `"Anything cheaper?"`.
- **Anti-Hallucination & Fallback Transparency:** Strictly grounded in MongoDB `Outlet` records—never invents dishes or prices. Automatically runs in **Deterministic Fallback Mode** (clearly disclosed in the UI) when no external LLM key is configured.
- **Smart Meal Finder & 3-Dish Comparison:** Transparent `0–100` scoring across *High Protein*, *Lower Calorie*, *Balanced Meal*, and *Budget-Friendly* goals, plus side-by-side macro, price, and ingredient comparison for up to 3 dishes.

### Nutritional Intelligence & ML v2.0 Microservice
- **Persistent Python ML Service (`127.0.0.1:5002`):** Serves scikit-learn / XGBoost models warmed on Express startup:
  - **9-Class Nutritional Clustering (`RandomForestClassifier`):** Test accuracy `78.03%`, Macro F1 `0.6185`; emits `lowConfidenceWarning` whenever top probability `< 50%` so overlapping macro profiles are never misrepresented as dietary truth.
  - **Calorie Estimation (`LinearRegression` vs. Atwater `4P+4C+9F`):** Test RMSE `9.5292`, R² `0.9948`, paired with a serving-size gram scaler (`10g–2000g`) and energy share breakdown.
  - **KNN Cosine Similarity:** Retrieves top-4 external matches from `2,305` cleaned HF 5K Indian food records and `128` cooked Katori references (`home`, `restaurant`, `dhaba`).

### Staff & Kitchen Management
- **Role-Isolated Staff Portal:** Outlet-scoped JWT login (`outletId + staffId`), live Open/Closed port toggle, 4-stage KDS order board, live stock toggles, full menu & nutritional metadata editor, and daily revenue/top-dishes analytics.

---

## Product Screenshots

| Campus Port Hub (11 Outlets) | Smart Meal Finder |
|---|---|
| ![Campus Port Hub](evidence/overhaul_1440_outlets_hub.png) | ![Smart Meal Finder](evidence/final_smart_meal_finder.png) |

| ML Nutrition Intelligence & KNN | HELM AI Chatbot & Live Cart |
|---|---|
| ![ML Nutrition Intelligence](evidence/overhaul_1440_nutrition_ml.png) | ![HELM AI Chatbot](evidence/overhaul_1440_chatbot_cart.png) |

---

## System Architecture & Technology Stack

```text
┌───────────────────────────┐     REST + JWT      ┌──────────────────────────────────┐
│  Vanilla JS SPA (:5500)   │ ◄─────────────────► │   Express.js REST API (:5001)    │
│  Port Hub · HELM AI · KDS │                     │   Auth · Cart · Orders · AI/ML   │
└───────────────────────────┘                     └───────────┬──────────────┬───────┘
                                                              │ Mongoose     │ http.request
                                                              ▼              ▼
                                                  ┌──────────────────┐  ┌─────────────────────────┐
                                                  │  MongoDB (:27017)│  │ Python ML Server (:5002)│
                                                  │  Users (+cart),  │  │ RandomForest · LinearReg│
                                                  │  Outlets, Orders │  │ KNN (HF 5K + Katori)    │
                                                  └──────────────────┘  └─────────────────────────┘
```

- **Frontend:** HTML5, CSS3 (Grid/Flexbox), Vanilla ES6 JavaScript
- **Backend:** Node.js (≥ 18), Express.js, Mongoose ODM, `mongodb-memory-server` (automatic offline fallback)
- **ML Service:** Python 3.11+, scikit-learn, XGBoost, joblib, NumPy, Pandas
- **Security:** `helmet`, `cors`, `express-rate-limit`, `express-mongo-sanitize`, `xss-clean`, `bcryptjs`, `jsonwebtoken`
- **Testing:** Jest, Supertest, Playwright

---

## Repository Structure

```text
Hungry Helm/
├── frontend/                  # Responsive SPA (index.html, script.js, styles.css)
├── backend/
│   ├── config/                # DB connector, core seed & 6-outlet expansion seed
│   ├── controllers/           # Auth, Outlet, Order, Payment, Analytics controllers
│   ├── middleware/            # JWT RBAC & error handler
│   ├── models/                # User (+cart), Outlet (+menu), Order, Payment schemas
│   ├── routes/                # /api/{auth,outlets,cart,orders,payment,ai,ml,analytics}
│   ├── services/              # AI engines (conversationManager, recommendationEngine) & mlService
│   └── tests/                 # Jest + Supertest integration suites
├── ml/
│   ├── src/                   # Data prep, training, evaluation & persistent ml_server.py
│   ├── data/                  # Cleaned HF 5K (2,305), Katori (128) & metadata
│   ├── artifacts/             # Trained .joblib models & metadata JSON
│   └── reports/               # Confusion matrix & regression evaluation plots
├── reports/                   # Engineering Audit, ML Model Card, Dataset Provenance, Test Results
├── evidence/                  # Product screenshots
├── .env.example               # Sanitized environment template
└── README.md
```

---

## Getting Started

### 1. Environment Configuration
```bash
cp backend/.env.example backend/.env
```
Configure `backend/.env`:
- `PORT=5001` *(avoids macOS AirPlay Receiver on port 5000)*
- `MONGO_URI` *(optional — omit or leave blank to auto-boot `mongodb-memory-server` with seeded outlets & accounts)*
- `JWT_SECRET` *(minimum 32 random characters)*
- **AI Provider (Optional):** Set `AI_PROVIDER` (`fallback`, `openai`, `anthropic`, `gemini`, or `ollama`) and `AI_API_KEY`. Defaults to `fallback` (database & ML grounded).

### 2. Install & Run Backend
```bash
cd backend
npm install
npm run dev
```

### 3. Run Frontend
```bash
python3 -m http.server 5500 --directory frontend
```
Open `http://localhost:5500` in your browser.
- **Demo Student:** `prikshit@bennett.edu.in` / `password`
- **Demo Staff (THE MOMO BOX):** Outlet `THE MOMO BOX`, Staff ID `MB-STAFF-001` / `staff123`

### 4. Run Tests
```bash
cd backend
npx jest tests/overhaul-ml-cart-chat.test.js tests/ml-and-outlets.test.js tests/smart-meal-intelligence.test.js --runInBand --forceExit
```

---

## Known Limitations
- **Estimated Nutrition Basis:** All 97 campus menu items carry `nutritionConfidence: 'Estimated'` (computed from documented recipe assumptions) rather than laboratory calorimetry (`Verified`).
- **AI Fallback Mode:** Without an external LLM API key configured, HELM AI runs in Deterministic Fallback Mode (transparently indicated in the chat UI).
- **Payment Scope:** Cash at Counter and 12-digit UPI UTR confirmation are implemented end-to-end; automated Razorpay gateway fields in `Payment.js` are a schema scaffold only.
