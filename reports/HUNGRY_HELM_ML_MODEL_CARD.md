# Hungry Helm — ML Model Card (`v2.0`)

**Models Covered:**
1. **Food Category Classifier** (`RandomForestClassifier` — macro-based 9-class nutritional clustering)
2. **Calorie Regressor** (`LinearRegression` — per-100g calorie estimator benchmarked against Atwater `4P + 4C + 9F`)
3. **Nutritionally Similar Food Retriever** (`NearestNeighbors` — cosine similarity over `StandardScaler` per-100g macro vectors)

**Artifact Directory:** `ml/artifacts/`  
**Evaluation Plots:** `ml/reports/food_classifier_confusion_matrix.png`, `ml/reports/calorie_regressor_actual_vs_predicted.png`  
**Serving Runtime:** Persistent Python HTTP microservice (`ml/src/ml_server.py` on `127.0.0.1:5002`)

---

## 1. Training Data & Split Strategy

- **Primary Supervised Dataset:** `ml/data/processed/indian_foods_5k_clean_v1.csv` derived from `thebarbellcrew/indian-food-nutrition-5k` (`5,020` raw rows -> `2,496` name duplicates removed -> `219` macro duplicates removed -> **`2,305`** unique dishes).
- **Stratified Splits (`random_state=42`):**
  - Train: **1,613**
  - Validation: **346**
  - Test: **346**
- **Missing Values Handling:** `fiber_g_per_100g` was missing in `2,851` raw rows (left as `NaN` in cleaned CSV and imputed using training-split median inside the scikit-learn pipeline to avoid data leakage).
- **Katori Cooked Reference Catalog:** `ml/data/processed/katori_cooked_clean_v1.csv` (**128** records across `63` Indian dishes in `home`/`restaurant`/`dhaba` preparations) kept strictly separate for KNN cooked reference lookup (has no fiber column).

### Class Distribution in `indian_foods_5k_clean_v1.csv` (`n=2,305`)

| Category | Count | Share |
|---|---:|---:|
| `non-veg` | 952 | 41.30% |
| `dal` | 343 | 14.88% |
| `dairy` | 338 | 14.66% |
| `grains` | 286 | 12.41% |
| `curry` | 185 | 8.03% |
| `snacks` | 93 | 4.03% |
| `fruits` | 91 | 3.95% |
| `drinks` | 10 | 0.43% |
| `desserts` | 7 | 0.30% |

---

## 2. Task 1 — Food Category Classification (9 Classes)

- **Input Features (per 100g):** `calories_kcal_per_100g`, `protein_g_per_100g`, `carbs_g_per_100g`, `fat_g_per_100g`, `fiber_g_per_100g`.
- **Model Selection Criterion:** **Validation Macro F1** (to penalize majority-class bias on imbalanced classes).

### Model Comparison (`validation` vs `test`, `n=346` each)

| Model | Val Accuracy | Val Macro F1 | Val Weighted F1 | Test Accuracy | Test Macro Precision | Test Macro Recall | Test Macro F1 | Test Weighted F1 | Test Log Loss |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **RandomForestClassifier (Selected)** | **0.7312** | **0.5880** | **0.7369** | 0.7803 | 0.6055 | 0.6424 | 0.6185 | 0.7881 | 1.2177 |
| XGBoostClassifier | 0.7341 | 0.4937 | 0.7292 | 0.8092 | 0.6379 | 0.6312 | 0.6334 | 0.8079 | 0.7064 |
| LogisticRegression | 0.5145 | 0.4378 | 0.5447 | 0.4653 | 0.4100 | 0.5295 | 0.3738 | 0.5042 | 1.5163 |

### Per-Class Test Performance (`RandomForestClassifier`, `n=346`)

| Class | Precision | Recall | F1 | Support |
|---|---:|---:|---:|---:|
| `curry` | 0.6667 | 0.8571 | 0.7500 | 28 |
| `dairy` | 0.7500 | 0.7200 | 0.7347 | 50 |
| `dal` | 0.7778 | 0.8235 | 0.8000 | 51 |
| `desserts` | 0.0000 | 0.0000 | 0.0000 | 1 |
| `drinks` | 0.5000 | 0.5000 | 0.5000 | 2 |
| `fruits` | 0.3333 | 0.5714 | 0.4211 | 14 |
| `grains` | 0.7727 | 0.7907 | 0.7816 | 43 |
| `non-veg` | 0.9350 | 0.8042 | 0.8647 | 143 |
| `snacks` | 0.7143 | 0.7143 | 0.7143 | 14 |

### Suitability Limitation & "Paneer Momos" Diagnostic

Macronutrients alone **cannot reliably distinguish vegetarian vs non-vegetarian dishes** when macro ratios overlap. For example, **Paneer Momos** (`340 kcal, 14g protein, 42g carbs, 12g fat, 3g fiber` per `190g` -> per 100g: `178.95 kcal, 7.37g protein, 22.11g carbs, 6.32g fat, 1.58g fiber`) receives:
- `non-veg`: `0.320` (32.0%)
- `dairy`: `0.195` (19.5%)
- `dal`: `0.190` (19.0%)
- `grains`: `0.130` (13.0%)
- `snacks`: `0.120` (12.0%)

**Design Decision:** No silent post-hoc override is applied. Instead, whenever top probability is `< 0.50`, `/api/ml/predict` returns `lowConfidenceWarning` and the UI displays a warning badge clarifying that the label reflects macro-profile clustering rather than dietary/ingredient truth.

---

## 3. Task 2 — Calorie Regression (`kcal / 100g`) Benchmarked Against Atwater Baseline

- **Input Features (per 100g):** `protein_g_per_100g`, `carbs_g_per_100g`, `fat_g_per_100g`, `fiber_g_per_100g`.
- **Selection Criterion:** Lowest Validation RMSE among trained ML models, explicitly benchmarked against the deterministic Atwater formula (`4*Protein + 4*Carbs + 9*Fat`).

### Model & Baseline Comparison (`n=346` Test Split)

| Model | Val MAE | Val RMSE | Val R² | Test MAE | Test RMSE | Test R² | Test Residual P95 Abs | Test Residual Max Abs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `AtwaterFormulaBaseline (4P+4C+9F)` | 6.1182 | 11.1809 | 0.9919 | 5.8924 | 10.7526 | 0.9933 | 23.0750 | 60.7000 |
| **`LinearRegression` (Selected)** | **5.9298** | **8.9752** | **0.9948** | **6.2292** | **9.5292** | **0.9948** | **17.5771** | **56.6342** |
| `RandomForestRegressor` | 7.7027 | 12.9545 | 0.9891 | 7.2973 | 10.9653 | 0.9931 | 22.4025 | 69.8704 |
| `XGBoostRegressor` | 7.5938 | 12.1694 | 0.9904 | 6.6819 | 11.3143 | 0.9926 | 21.7827 | 93.2007 |

### Recovered LinearRegression Coefficients (Unscaled)

- `protein_coef`: `4.0316` kcal/g
- `carbs_coef`: `3.9071` kcal/g
- `fat_coef`: `8.6127` kcal/g
- `fiber_coef`: `-0.7277` kcal/g
- `intercept`: `6.7397` kcal

**Scientific Interpretation:** Calories are physically governed by Atwater energy constants (`~4, 4, 9`); `LinearRegression` empirically recovers those physical weights with a slight negative dietary-fiber adjustment (`-0.7277`). The UI shows **both** ML predicted calories and Atwater formula calories side-by-side per `100g` and scaled serving size.

---

## 4. Task 3 — Nutritionally Similar Food Retrieval (`KNN`)

- **Method:** Cosine similarity over `StandardScaler`-normalized per-100g nutrition vectors.
- **Indexes Built:**
  - `similar_food_knn.joblib` (`2,305` HF 5K dishes; 5-feature vector including calories/macros/fiber)
  - `katori_knn.joblib` (`128` cooked dishes from Katori; calories/protein/carbs/fat per 100g)
- **Intended Use:** Helping students find comparable Indian dishes and home/restaurant/dhaba nutritional references for any campus dish or custom macro profile.
