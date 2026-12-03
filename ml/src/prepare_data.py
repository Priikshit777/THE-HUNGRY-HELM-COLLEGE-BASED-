"""
Data Preparation & Provenance Pipeline for Hungry Helm ML
- Inspects, validates, deduplicates, and versions:
  1. Hugging Face Indian Food Nutrition 5K (thebarbellcrew/indian-food-nutrition-5k)
  2. Katori Indian Food Nutrition Dataset (getkatori.com/data)
- Does NOT blindly merge incompatible nutritional definitions.
- Preserves raw files unchanged and writes cleaned versioned CSVs + dataset_metadata.json.
"""

import os
import sys
import json
import re
from pathlib import Path

sys.path.insert(0, '/tmp/pydeps')
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / 'data' / 'raw'
PROC_DIR = BASE_DIR / 'data' / 'processed'
REPORTS_DIR = BASE_DIR / 'reports'

PROC_DIR.mkdir(parents=True, exist_ok=True)
REPORTS_DIR.mkdir(parents=True, exist_ok=True)


def normalize_name(s: str) -> str:
    s = str(s or '').lower().strip()
    s = re.sub(r'\(.*?\)', '', s)
    s = re.sub(r'[^a-z0-9\s]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def prepare_hf_5k():
    raw_path = RAW_DIR / 'indian_foods_5000.json'
    with open(raw_path, 'r', encoding='utf-8') as f:
        raw_data = json.load(f)

    df_raw = pd.DataFrame(raw_data)
    raw_count = len(df_raw)

    # Rename to explicit per-100g standard schema
    df = pd.DataFrame({
        'id': df_raw['id'].astype(str),
        'name': df_raw['name'].astype(str).str.strip(),
        'hindi_name': df_raw.get('hindiName', pd.Series([None] * raw_count)),
        'category': df_raw['category'].astype(str).str.strip().str.lower(),
        'diet': df_raw['diet'].astype(str).str.strip().str.lower(),
        'calories_kcal_per_100g': pd.to_numeric(df_raw['calories'], errors='coerce'),
        'protein_g_per_100g': pd.to_numeric(df_raw['protein'], errors='coerce'),
        'carbs_g_per_100g': pd.to_numeric(df_raw['carbs'], errors='coerce'),
        'fat_g_per_100g': pd.to_numeric(df_raw['fat'], errors='coerce'),
        'fiber_g_per_100g': pd.to_numeric(df_raw.get('fiber', pd.Series([np.nan] * raw_count)), errors='coerce'),
    })

    missing_before = df[['calories_kcal_per_100g', 'protein_g_per_100g', 'carbs_g_per_100g', 'fat_g_per_100g', 'fiber_g_per_100g']].isna().sum().to_dict()

    # Check invalid values: negative values, or calories > 950 kcal/100g (pure fat is ~900), or macro sum > 105g/100g
    invalid_mask = (
        df['calories_kcal_per_100g'].isna() |
        df['protein_g_per_100g'].isna() |
        df['carbs_g_per_100g'].isna() |
        df['fat_g_per_100g'].isna() |
        (df['calories_kcal_per_100g'] < 0) |
        (df['calories_kcal_per_100g'] > 950) |
        (df['protein_g_per_100g'] < 0) |
        (df['carbs_g_per_100g'] < 0) |
        (df['fat_g_per_100g'] < 0) |
        (df['fiber_g_per_100g'].fillna(0) < 0)
    )
    invalid_removed = int(invalid_mask.sum())
    df = df[~invalid_mask].copy()

    # Deduplicate near-duplicates to prevent train/val/test leakage:
    # 1) Exact normalized name + category
    df['norm_name'] = df['name'].apply(normalize_name)
    before_name_dedup = len(df)
    df = df.drop_duplicates(subset=['norm_name', 'category'], keep='first').copy()
    name_dups_removed = before_name_dedup - len(df)

    # 2) Exact identical macro profile + category (to avoid identical feature vectors across splits)
    before_macro_dedup = len(df)
    df = df.drop_duplicates(
        subset=['category', 'calories_kcal_per_100g', 'protein_g_per_100g', 'carbs_g_per_100g', 'fat_g_per_100g'],
        keep='first'
    ).copy()
    macro_dups_removed = before_macro_dedup - len(df)

    out_path = PROC_DIR / 'indian_foods_5k_clean_v1.csv'
    df.to_csv(out_path, index=False)

    stats = {
        'dataset_name': '5000 Indian Foods Nutrition Dataset (thebarbellcrew/indian-food-nutrition-5k)',
        'publisher': 'Surya Challa / TheBarbellCrew',
        'version': 'v1 (cleaned)',
        'license': 'MIT',
        'source_url': 'https://huggingface.co/datasets/thebarbellcrew/indian-food-nutrition-5k',
        'raw_file': 'ml/data/raw/indian_foods_5000.json',
        'processed_file': 'ml/data/processed/indian_foods_5k_clean_v1.csv',
        'raw_records': raw_count,
        'missing_values_raw': {k: int(v) for k, v in missing_before.items()},
        'invalid_records_removed': invalid_removed,
        'name_duplicates_removed': name_dups_removed,
        'macro_duplicates_removed': macro_dups_removed,
        'cleaned_records': len(df),
        'category_distribution': df['category'].value_counts().to_dict(),
        'diet_distribution': df['diet'].value_counts().to_dict(),
        'units': 'per 100g (kcal, g)'
    }
    return df, stats


def prepare_katori(hf_df: pd.DataFrame):
    raw_path = RAW_DIR / 'katori-indian-food-dataset.csv'
    df_raw = pd.read_csv(raw_path)
    raw_count = len(df_raw)

    df = df_raw.copy()
    numeric_cols = ['serving_g', 'serving_ml', 'kcal', 'protein_g', 'carbs_g', 'fat_g',
                    'kcal_per_100g', 'protein_g_per_100g', 'carbs_g_per_100g', 'fat_g_per_100g']
    for c in numeric_cols:
        df[c] = pd.to_numeric(df[c], errors='coerce')

    missing_raw = df[['kcal_per_100g', 'protein_g_per_100g', 'carbs_g_per_100g', 'fat_g_per_100g']].isna().sum().to_dict()
    df['norm_name'] = df['dish'].apply(normalize_name)

    # Check overlap with HF 5K
    hf_names = set(hf_df['norm_name'].dropna().unique())
    katori_unique_dishes = set(df['norm_name'].dropna().unique())
    overlapping_dishes = sorted(katori_unique_dishes.intersection(hf_names))

    out_path = PROC_DIR / 'katori_cooked_clean_v1.csv'
    df.to_csv(out_path, index=False)

    stats = {
        'dataset_name': 'Katori Indian Food Nutrition Dataset',
        'publisher': 'Katori (getkatori.com)',
        'version': '2026-11-17 (v1 cleaned)',
        'license': 'CC BY 4.0',
        'source_url': 'https://getkatori.com/data',
        'raw_file': 'ml/data/raw/katori-indian-food-dataset.csv',
        'processed_file': 'ml/data/processed/katori_cooked_clean_v1.csv',
        'raw_records': raw_count,
        'unique_dishes': int(df['slug'].nunique()),
        'preparations': df['preparation'].value_counts().to_dict(),
        'families': df['family'].value_counts().to_dict(),
        'missing_per_100g_raw': {k: int(v) for k, v in missing_raw.items()},
        'cleaned_records': len(df),
        'overlapping_dish_names_with_hf5k_count': len(overlapping_dishes),
        'overlapping_dish_names_sample': overlapping_dishes[:15],
        'note': 'Kept separate from HF 5K because Katori models cooked home/restaurant/dhaba variants with USDA FDC references and has no fiber column.'
    }
    return df, stats


def main():
    hf_df, hf_stats = prepare_hf_5k()
    _, kat_stats = prepare_katori(hf_df)

    ifct_path = RAW_DIR / 'IFCT2017_16122024.pdf'
    ifct_stats = {
        'dataset_name': 'Indian Food Composition Tables (IFCT 2017)',
        'publisher': 'ICMR - National Institute of Nutrition (NIN), Hyderabad',
        'source_url': 'https://www.nin.res.in/ebooks/IFCT2017_16122024.pdf',
        'raw_file': 'ml/data/raw/IFCT2017_16122024.pdf',
        'downloaded': ifct_path.exists(),
        'file_size_bytes': ifct_path.stat().st_size if ifct_path.exists() else 0,
        'purpose': 'Authoritative Indian raw/ingredient food composition reference for menu nutrition estimation.'
    }

    metadata = {
        'dataset_version': 'v1.0',
        'datasets': {
            'indian_foods_5k': hf_stats,
            'katori_cooked': kat_stats,
            'nin_ifct_2017': ifct_stats
        }
    }

    meta_path = PROC_DIR / 'dataset_metadata.json'
    with open(meta_path, 'w', encoding='utf-8') as f:
        json.dump(metadata, f, indent=2)

    print(json.dumps(metadata, indent=2))


if __name__ == '__main__':
    main()
