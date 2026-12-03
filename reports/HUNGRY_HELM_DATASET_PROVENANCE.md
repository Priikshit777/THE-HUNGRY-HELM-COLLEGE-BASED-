# Hungry Helm — Dataset Provenance & Data Integrity Report

**Dataset Metadata Manifest:** `ml/data/processed/dataset_metadata.json` (`dataset_version: v1.0`)

---

## 1. External Datasets

### Dataset A — 5000 Indian Foods Nutrition Dataset (`thebarbellcrew/indian-food-nutrition-5k`)
- **Publisher / Source:** Surya Challa / TheBarbellCrew (`https://huggingface.co/datasets/thebarbellcrew/indian-food-nutrition-5k`)
- **License:** MIT
- **Raw Artifact (Untouched):** `ml/data/raw/indian_foods_5000.json`
- **Cleaned Artifact:** `ml/data/processed/indian_foods_5k_clean_v1.csv`
- **Curation & Deduplication Accounting:**
  - Raw records ingested: **5,020**
  - Missing values in raw input (`per 100g`): calories `0`, protein `0`, carbs `0`, fat `0`, fiber **`2,851`**
  - Invalid records removed: `0`
  - Exact/normalized name duplicates removed: **`2,496`**
  - Identical macro profile duplicates removed: **`219`**
  - Final cleaned unique records: **`2,305`** (`1,347` veg, `958` non-veg; 9 food categories)
- **Unit Standardization:** Per 100g (`calories_kcal_per_100g`, `protein_g_per_100g`, `carbs_g_per_100g`, `fat_g_per_100g`, `fiber_g_per_100g`).

### Dataset B — Katori Indian Food Nutrition Dataset
- **Publisher / Source:** Katori (`https://getkatori.com/data`, USDA FoodData Central references)
- **License:** CC BY 4.0
- **Version:** `2026-11-17 (v1 cleaned)`
- **Raw Artifact (Untouched):** `ml/data/raw/katori-indian-food-dataset.csv`
- **Cleaned Artifact:** `ml/data/processed/katori_cooked_clean_v1.csv`
- **Records:** **128** preparation records across **63** unique Indian dishes:
  - `home`: `63`
  - `restaurant`: `56`
  - `dhaba`: `9`
- **Dish Families:** Breads (`23`), Paneer (`16`), Chicken (`16`), Dal (`15`), Sweets (`14`), Biryani (`12`), South Indian (`11`), Chole and beans (`7`), Snacks (`7`), Rice (`5`), Drinks (`2`).
- **Missing Raw Per-100g Values:** `0` across calories, protein, carbs, and fat.
- **Separation Rationale:** Kept separate from `indian_foods_5k_clean_v1.csv` (`25` overlapping dish names) because Katori captures cooked home/restaurant/dhaba variations and omits dietary fiber.

### Reference C — Indian Food Composition Tables (`IFCT 2017`)
- **Publisher / Source:** ICMR – National Institute of Nutrition (NIN), Hyderabad (`https://www.nin.res.in/ebooks/IFCT2017_16122024.pdf`)
- **Local Raw Artifact:** `ml/data/raw/IFCT2017_16122024.pdf` (**10,711,040 bytes**, verified downloaded)
- **Purpose:** Authoritative raw/ingredient food composition reference guiding campus menu nutrition estimation.

---

## 2. Campus Outlet & Menu Database (`hungry_helm`)

All **11 outlets** and **97 menu items** live in MongoDB via `backend/config/seed.js` and `backend/config/newOutletsSeed.js`:

| Outlet ID | Outlet Name | Items | Origin |
|---|---|---:|---|
| `ik` | Infinity Kitchens | 10 | Core |
| `hc` | House of Chow | 8 | Core |
| `ss` | Southern Stories | 7 | Core |
| `sn` | Snapeats | 7 | Core |
| `hs` | Hotspot | 4 | Core |
| `mb` | THE MOMO BOX | 10 | Expansion |
| `b2b` | B2B | 10 | Expansion |
| `bbb` | Big Bear Bites | 9 | Expansion |
| `cv` | The Coffee Vault | 12 | Expansion |
| `bb` | Burritto Bros | 10 | Expansion |
| `ep` | EggsPert | 10 | Expansion |
| **Total** | **11 Outlets** | **97** | **36 Core + 61 Expansion** |

### Menu Nutrition Integrity Rules Enforced
- **Dietary / Veg Flag Consistency:** All `97` items satisfy `isVeg === ['vegetarian', 'vegan'].includes(dietaryType)` (`74` vegetarian/vegan items, `23` egg/non-veg items). Fixed pre-existing mismatches on `hc` Fried Rice (`dietaryType: 'egg'`) and `sn` Club Sandwich (`dietaryType: 'egg'`).
- **Serving & Provenance Fields:** All `97` items record positive `servingSizeGrams`, macro fields, `ingredients`, and `nutritionConfidence: 'Estimated'` (recipe-based estimates; zero items falsely claim `Verified` laboratory assay status).
- **ML Separation Guarantee:** Live predictions from `/api/ml/predict` are strictly labeled as ML estimates (`isModelPrediction: true`) and never mutate stored MongoDB menu nutrition records (`isDatabaseValue: true`).
