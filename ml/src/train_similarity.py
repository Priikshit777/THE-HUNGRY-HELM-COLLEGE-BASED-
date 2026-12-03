"""
Similar-Food Retrieval Training Script (KNN / Cosine Similarity)
Builds NearestNeighbors indexes over:
1. Indian Food Nutrition 5K cleaned records (2,305 records, 5 macro features)
2. Katori Cooked Indian Food Dataset (128 preparation records, 4 macro features)
Saves fitted preprocessing + KNN artifacts for real-time retrieval.
"""

import sys
import json
from pathlib import Path

sys.path.insert(0, '/tmp/pydeps')
import joblib
import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.neighbors import NearestNeighbors

BASE_DIR = Path(__file__).resolve().parent.parent
HF_PATH = BASE_DIR / 'data' / 'processed' / 'indian_foods_5k_clean_v1.csv'
KATORI_PATH = BASE_DIR / 'data' / 'processed' / 'katori_cooked_clean_v1.csv'
ARTIFACTS_DIR = BASE_DIR / 'artifacts'
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

HF_FEATURES = [
    'calories_kcal_per_100g',
    'protein_g_per_100g',
    'carbs_g_per_100g',
    'fat_g_per_100g',
    'fiber_g_per_100g'
]

KATORI_FEATURES = [
    'kcal_per_100g',
    'protein_g_per_100g',
    'carbs_g_per_100g',
    'fat_g_per_100g'
]


def build_hf_knn():
    df = pd.read_csv(HF_PATH)
    prep = Pipeline([
        ('imputer', SimpleImputer(strategy='median')),
        ('scaler', StandardScaler())
    ])
    X_scaled = prep.fit_transform(df[HF_FEATURES])
    knn = NearestNeighbors(n_neighbors=10, metric='cosine')
    knn.fit(X_scaled)

    bundle = {
        'preprocessor': prep,
        'knn': knn,
        'features': HF_FEATURES,
        'metric': 'cosine',
        'records': len(df),
        'dataset': 'thebarbellcrew/indian-food-nutrition-5k (cleaned v1.0)'
    }
    joblib.dump(bundle, ARTIFACTS_DIR / 'similar_food_knn.joblib')

    catalog = []
    for _, row in df.iterrows():
        catalog.append({
            'id': str(row['id']),
            'name': str(row['name']),
            'hindiName': None if pd.isna(row.get('hindi_name')) else str(row['hindi_name']),
            'category': str(row['category']),
            'diet': str(row['diet']),
            'calories_kcal_per_100g': round(float(row['calories_kcal_per_100g']), 2),
            'protein_g_per_100g': round(float(row['protein_g_per_100g']), 2),
            'carbs_g_per_100g': round(float(row['carbs_g_per_100g']), 2),
            'fat_g_per_100g': round(float(row['fat_g_per_100g']), 2),
            'fiber_g_per_100g': None if pd.isna(row['fiber_g_per_100g']) else round(float(row['fiber_g_per_100g']), 2),
            'source': 'HF Indian Food Nutrition 5K (v1)'
        })

    with open(ARTIFACTS_DIR / 'similar_food_catalog.json', 'w', encoding='utf-8') as f:
        json.dump(catalog, f)

    return len(catalog)


def build_katori_knn():
    df = pd.read_csv(KATORI_PATH)
    prep = Pipeline([
        ('imputer', SimpleImputer(strategy='median')),
        ('scaler', StandardScaler())
    ])
    X_scaled = prep.fit_transform(df[KATORI_FEATURES])
    knn = NearestNeighbors(n_neighbors=6, metric='cosine')
    knn.fit(X_scaled)

    bundle = {
        'preprocessor': prep,
        'knn': knn,
        'features': KATORI_FEATURES,
        'metric': 'cosine',
        'records': len(df),
        'dataset': 'Katori Indian Food Nutrition Dataset (CC BY 4.0)'
    }
    joblib.dump(bundle, ARTIFACTS_DIR / 'katori_knn.joblib')

    catalog = []
    for _, row in df.iterrows():
        catalog.append({
            'dish': str(row['dish']),
            'preparation': str(row['preparation']),
            'family': str(row['family']),
            'serving': str(row['serving']),
            'serving_g': None if pd.isna(row['serving_g']) else float(row['serving_g']),
            'kcal_per_100g': round(float(row['kcal_per_100g']), 2),
            'protein_g_per_100g': round(float(row['protein_g_per_100g']), 2),
            'carbs_g_per_100g': round(float(row['carbs_g_per_100g']), 2),
            'fat_g_per_100g': round(float(row['fat_g_per_100g']), 2),
            'confidence': str(row['confidence']),
            'fdc_ids': None if pd.isna(row.get('fdc_ids')) else str(row['fdc_ids']),
            'source': 'Katori Cooked Indian Food Dataset (CC BY 4.0)'
        })

    with open(ARTIFACTS_DIR / 'katori_catalog.json', 'w', encoding='utf-8') as f:
        json.dump(catalog, f)

    return len(catalog)


def main():
    hf_n = build_hf_knn()
    kat_n = build_katori_knn()
    meta = {
        'model_version': 'v2.0',
        'hf_knn_records': hf_n,
        'katori_knn_records': kat_n,
        'metric': 'cosine similarity over StandardScaler normalized per-100g nutrition vectors'
    }
    with open(ARTIFACTS_DIR / 'similarity_metadata.json', 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=2)
    print(json.dumps(meta, indent=2))


if __name__ == '__main__':
    main()
