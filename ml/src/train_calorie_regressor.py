"""
Task B — Calorie Regression & Atwater Baseline Comparison (Audited & Rebuilt)
Compares the standard deterministic Atwater energy formula (4*P + 4*C + 9*F)
against LinearRegression, RandomForestRegressor, and XGBoostRegressor.
Documents honestly that LinearRegression recovers the Atwater linear relationship.
"""

import sys
import json
from pathlib import Path

sys.path.insert(0, '/tmp/pydeps')
import joblib
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from xgboost import XGBRegressor

RANDOM_STATE = 42
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = BASE_DIR / 'data' / 'processed' / 'indian_foods_5k_clean_v1.csv'
ARTIFACTS_DIR = BASE_DIR / 'artifacts'
REPORTS_DIR = BASE_DIR / 'reports'

ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
REPORTS_DIR.mkdir(parents=True, exist_ok=True)

FEATURE_NAMES = [
    'protein_g_per_100g',
    'carbs_g_per_100g',
    'fat_g_per_100g',
    'fiber_g_per_100g'
]
TARGET_NAME = 'calories_kcal_per_100g'


def compute_metrics_and_residuals(y_true, y_pred):
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)
    residuals = y_true - y_pred
    abs_res = np.abs(residuals)
    return {
        'mae': round(float(mean_absolute_error(y_true, y_pred)), 4),
        'rmse': round(float(np.sqrt(mean_squared_error(y_true, y_pred))), 4),
        'r2': round(float(r2_score(y_true, y_pred)), 4),
        'residuals': {
            'mean': round(float(np.mean(residuals)), 4),
            'std': round(float(np.std(residuals)), 4),
            'median': round(float(np.median(residuals)), 4),
            'p95_abs': round(float(np.percentile(abs_res, 95)), 4),
            'max_abs': round(float(np.max(abs_res)), 4)
        }
    }


def atwater_predict(X: pd.DataFrame):
    return (
        4.0 * X['protein_g_per_100g'].values +
        4.0 * X['carbs_g_per_100g'].values +
        9.0 * X['fat_g_per_100g'].values
    )


def plot_actual_vs_predicted(y_true, y_pred, model_name, out_path):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.5, 4.8))

    ax1.scatter(y_true, y_pred, alpha=0.45, s=18, color='#1a5f5a', edgecolors='none')
    lims = [min(float(np.min(y_true)), float(np.min(y_pred))),
            max(float(np.max(y_true)), float(np.max(y_pred)))]
    ax1.plot(lims, lims, 'r--', lw=1.5, label='Ideal (y = x)')
    ax1.set_xlabel('Actual Calories (kcal / 100g)')
    ax1.set_ylabel('Predicted Calories (kcal / 100g)')
    ax1.set_title(f'Actual vs Predicted — {model_name}')
    ax1.legend()
    ax1.grid(alpha=0.25)

    residuals = np.asarray(y_true) - np.asarray(y_pred)
    ax2.hist(residuals, bins=35, color='#2a7f78', edgecolor='white', alpha=0.85)
    ax2.axvline(0, color='r', linestyle='--', lw=1.2)
    ax2.set_xlabel('Residual (Actual - Predicted kcal / 100g)')
    ax2.set_ylabel('Count')
    ax2.set_title(f'Residual Distribution — {model_name} (Test Set)')
    ax2.grid(alpha=0.25)

    fig.tight_layout()
    plt.savefig(out_path, dpi=150)
    plt.close(fig)


def main():
    df = pd.read_csv(DATA_PATH)
    X = df[FEATURE_NAMES]
    y = df[TARGET_NAME]
    strat = df['category']

    X_train, X_temp, y_train, y_temp, _, strat_temp = train_test_split(
        X, y, strat, test_size=0.30, stratify=strat, random_state=RANDOM_STATE
    )
    X_val, X_test, y_val, y_test = train_test_split(
        X_temp, y_temp, test_size=0.50, stratify=strat_temp, random_state=RANDOM_STATE
    )

    # 1. Atwater baseline (deterministic formula, no training)
    atwater_val = compute_metrics_and_residuals(y_val, atwater_predict(X_val))
    atwater_test = compute_metrics_and_residuals(y_test, atwater_predict(X_test))

    results = {
        'AtwaterFormulaBaseline (4P+4C+9F)': {
            'validation': atwater_val,
            'test': atwater_test
        }
    }

    candidates = {
        'LinearRegression': Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler()),
            ('reg', LinearRegression())
        ]),
        'RandomForestRegressor': Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler()),
            ('reg', RandomForestRegressor(n_estimators=200, random_state=RANDOM_STATE, n_jobs=-1))
        ]),
        'XGBoostRegressor': Pipeline([
            ('imputer', SimpleImputer(strategy='median')),
            ('scaler', StandardScaler()),
            ('reg', XGBRegressor(
                n_estimators=200, max_depth=5, learning_rate=0.1, random_state=RANDOM_STATE, n_jobs=-1
            ))
        ])
    }

    best_name = None
    best_val_rmse = float('inf')
    best_model = None
    best_test_preds = None
    lr_coefs = {}

    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        val_preds = pipe.predict(X_val)
        test_preds = pipe.predict(X_test)
        val_m = compute_metrics_and_residuals(y_val, val_preds)
        test_m = compute_metrics_and_residuals(y_test, test_preds)
        results[name] = {
            'validation': val_m,
            'test': test_m
        }

        if name == 'LinearRegression':
            reg = pipe.named_steps['reg']
            scaler = pipe.named_steps['scaler']
            raw_c = reg.coef_ / scaler.scale_
            raw_i = reg.intercept_ - np.sum(reg.coef_ * scaler.mean_ / scaler.scale_)
            lr_coefs = {
                'protein_coef': round(float(raw_c[0]), 4),
                'carbs_coef': round(float(raw_c[1]), 4),
                'fat_coef': round(float(raw_c[2]), 4),
                'fiber_coef': round(float(raw_c[3]), 4),
                'intercept': round(float(raw_i), 4)
            }

        if val_m['rmse'] < best_val_rmse:
            best_val_rmse = val_m['rmse']
            best_name = name
            best_model = pipe
            best_test_preds = test_preds

    plot_path = REPORTS_DIR / 'calorie_regressor_actual_vs_predicted.png'
    plot_actual_vs_predicted(y_test.values, best_test_preds, best_name, plot_path)

    joblib.dump(best_model, ARTIFACTS_DIR / 'calorie_regressor_best.joblib')

    metadata = {
        'model_version': 'v2.0',
        'task': 'Calorie Regression (kcal per 100g)',
        'note': (
            'Macronutrient-based calorie estimation is governed by known Atwater energy relationships '
            '(4 kcal/g protein & carbs, 9 kcal/g fat). LinearRegression empirically recovers these weights '
            'with a small negative adjustment for dietary fibre and serves as a supervised regression '
            'verification rather than a novel discovery.'
        ),
        'dataset': 'indian_foods_5k_clean_v1.csv (thebarbellcrew/indian-food-nutrition-5k)',
        'dataset_version': 'v1.0',
        'random_state': RANDOM_STATE,
        'split_sizes': {
            'train': int(len(X_train)),
            'validation': int(len(X_val)),
            'test': int(len(X_test)),
            'total': int(len(df))
        },
        'features': FEATURE_NAMES,
        'target': TARGET_NAME,
        'selection_criterion': 'Lowest Validation RMSE among trained ML models (benchmarked against Atwater baseline)',
        'best_model': best_name,
        'linear_regression_learned_coefficients': lr_coefs,
        'all_model_results': results,
        'artifacts': {
            'model_path': 'ml/artifacts/calorie_regressor_best.joblib',
            'actual_vs_predicted_plot': 'ml/reports/calorie_regressor_actual_vs_predicted.png'
        }
    }

    with open(ARTIFACTS_DIR / 'calorie_regressor_metadata.json', 'w', encoding='utf-8') as f:
        json.dump(metadata, f, indent=2)

    print(json.dumps({
        'best_model': best_name,
        'learned_coefs': lr_coefs,
        'atwater_test': atwater_test,
        'best_ml_test': results[best_name]['test']
    }, indent=2))


if __name__ == '__main__':
    main()
