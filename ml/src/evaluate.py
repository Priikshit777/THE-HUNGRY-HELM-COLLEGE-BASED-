"""
Model Evaluation & Artifact Verification Script
Verifies that saved artifacts load cleanly and outputs consolidated evaluation metrics.
"""

import sys
import json
from pathlib import Path

sys.path.insert(0, '/tmp/pydeps')
import joblib
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = BASE_DIR / 'artifacts'


def main():
    clf = joblib.load(ARTIFACTS_DIR / 'food_classifier_best.joblib')
    le = joblib.load(ARTIFACTS_DIR / 'food_classifier_label_encoder.joblib')
    reg = joblib.load(ARTIFACTS_DIR / 'calorie_regressor_best.joblib')

    with open(ARTIFACTS_DIR / 'food_classifier_metadata.json', 'r', encoding='utf-8') as f:
        clf_meta = json.load(f)
    with open(ARTIFACTS_DIR / 'calorie_regressor_metadata.json', 'r', encoding='utf-8') as f:
        reg_meta = json.load(f)

    # Smoke test predictions on a sample input (Paneer Butter Masala per 100g ~ 168 kcal, 7.2g P, 7.2g C, 12.8g F, 1.2g fiber)
    sample_clf = pd.DataFrame([{
        'calories_kcal_per_100g': 168.0,
        'protein_g_per_100g': 7.2,
        'carbs_g_per_100g': 7.2,
        'fat_g_per_100g': 12.8,
        'fiber_g_per_100g': 1.2
    }])
    sample_reg = pd.DataFrame([{
        'protein_g_per_100g': 7.2,
        'carbs_g_per_100g': 7.2,
        'fat_g_per_100g': 12.8,
        'fiber_g_per_100g': 1.2
    }])

    pred_cat = le.inverse_transform(clf.predict(sample_clf))[0]
    pred_cal = float(reg.predict(sample_reg)[0])

    summary = {
        'artifacts_loaded': True,
        'classifier': {
            'best_model': clf_meta['best_model'],
            'test_metrics': clf_meta['all_model_results'][clf_meta['best_model']]['test'],
            'smoke_test_prediction': pred_cat
        },
        'regressor': {
            'best_model': reg_meta['best_model'],
            'test_metrics': reg_meta['all_model_results'][reg_meta['best_model']]['test'],
            'smoke_test_prediction_kcal_per_100g': round(pred_cal, 2)
        }
    }
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
