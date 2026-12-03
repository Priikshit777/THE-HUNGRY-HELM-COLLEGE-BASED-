"""
Persistent ML Inference HTTP Microservice for Hungry Helm
Loads all trained joblib models and reference catalogs ONCE at startup.
Safely handles paths containing spaces/special characters via pathlib.
"""

import os
import sys
import json
import time
import signal
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# Resolve local dependency cache or active environment cleanly
if os.path.isdir('/tmp/pydeps') and '/tmp/pydeps' not in sys.path:
    sys.path.insert(0, '/tmp/pydeps')

import joblib
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = BASE_DIR / 'artifacts'
PROCESSED_DIR = BASE_DIR / 'data' / 'processed'
START_TIME = time.time()


class MLState:
    loaded = False
    error = None
    clf = None
    le = None
    reg = None
    hf_knn_bundle = None
    hf_catalog = []
    kat_knn_bundle = None
    kat_catalog = []
    clf_meta = None
    reg_meta = None
    sim_meta = None
    ds_meta = None


def load_all_artifacts():
    try:
        MLState.clf = joblib.load(ARTIFACTS_DIR / 'food_classifier_best.joblib')
        MLState.le = joblib.load(ARTIFACTS_DIR / 'food_classifier_label_encoder.joblib')
        MLState.reg = joblib.load(ARTIFACTS_DIR / 'calorie_regressor_best.joblib')
        MLState.hf_knn_bundle = joblib.load(ARTIFACTS_DIR / 'similar_food_knn.joblib')
        MLState.kat_knn_bundle = joblib.load(ARTIFACTS_DIR / 'katori_knn.joblib')

        with open(ARTIFACTS_DIR / 'similar_food_catalog.json', 'r', encoding='utf-8') as f:
            MLState.hf_catalog = json.load(f)
        with open(ARTIFACTS_DIR / 'katori_catalog.json', 'r', encoding='utf-8') as f:
            MLState.kat_catalog = json.load(f)
        with open(ARTIFACTS_DIR / 'food_classifier_metadata.json', 'r', encoding='utf-8') as f:
            MLState.clf_meta = json.load(f)
        with open(ARTIFACTS_DIR / 'calorie_regressor_metadata.json', 'r', encoding='utf-8') as f:
            MLState.reg_meta = json.load(f)
        with open(ARTIFACTS_DIR / 'similarity_metadata.json', 'r', encoding='utf-8') as f:
            MLState.sim_meta = json.load(f)
        with open(PROCESSED_DIR / 'dataset_metadata.json', 'r', encoding='utf-8') as f:
            MLState.ds_meta = json.load(f)

        MLState.loaded = True
        MLState.error = None
    except Exception as exc:
        MLState.loaded = False
        MLState.error = str(exc)
        raise


def validate_inputs(payload: dict):
    if not isinstance(payload, dict):
        raise ValueError('Payload must be a JSON object')

    def to_num(key, default=None, required=False, min_val=0.0, max_val=2000.0):
        val = payload.get(key, default)
        if val is None or val == '':
            if required:
                raise ValueError(f'Missing required numeric field: {key}')
            return None
        try:
            num = float(val)
        except (TypeError, ValueError):
            raise ValueError(f'Field "{key}" must be a valid number')
        if not np.isfinite(num) or num < min_val or num > max_val:
            raise ValueError(f'Field "{key}" must be between {min_val} and {max_val}')
        return num

    protein = to_num('protein', required=True, min_val=0.0, max_val=100.0)
    carbs = to_num('carbs', required=True, min_val=0.0, max_val=100.0)
    fat = to_num('fat', required=True, min_val=0.0, max_val=100.0)
    fiber = to_num('fiber', default=None, required=False, min_val=0.0, max_val=100.0)
    calories = to_num('calories', default=None, required=False, min_val=0.0, max_val=950.0)
    serving_g = to_num('servingSizeGrams', default=100.0, required=False, min_val=1.0, max_val=5000.0)
    top_k = int(to_num('topK', default=5, required=False, min_val=1, max_val=10))

    return {
        'protein': protein,
        'carbs': carbs,
        'fat': fat,
        'fiber': fiber,
        'calories': calories,
        'serving_g': serving_g,
        'top_k': top_k
    }


def find_similar_foods(calories_100g, protein, carbs, fat, fiber, top_k=5):
    # 1. HF 5K KNN (cosine similarity on 5 normalized macro features)
    hf_vec = pd.DataFrame([{
        'calories_kcal_per_100g': calories_100g,
        'protein_g_per_100g': protein,
        'carbs_g_per_100g': carbs,
        'fat_g_per_100g': fat,
        'fiber_g_per_100g': fiber if fiber is not None else np.nan
    }])
    hf_scaled = MLState.hf_knn_bundle['preprocessor'].transform(hf_vec)
    dists, idxs = MLState.hf_knn_bundle['knn'].kneighbors(hf_scaled, n_neighbors=min(top_k, len(MLState.hf_catalog)))
    hf_matches = []
    for dist, idx in zip(dists[0], idxs[0]):
        rec = dict(MLState.hf_catalog[int(idx)])
        rec['similarityScore'] = round(float(max(0.0, 1.0 - dist)), 4)
        hf_matches.append(rec)

    # 2. Katori Cooked Reference KNN (4 features)
    kat_vec = pd.DataFrame([{
        'kcal_per_100g': calories_100g,
        'protein_g_per_100g': protein,
        'carbs_g_per_100g': carbs,
        'fat_g_per_100g': fat
    }])
    kat_scaled = MLState.kat_knn_bundle['preprocessor'].transform(kat_vec)
    k_dists, k_idxs = MLState.kat_knn_bundle['knn'].kneighbors(kat_scaled, n_neighbors=min(3, len(MLState.kat_catalog)))
    kat_matches = []
    for dist, idx in zip(k_dists[0], k_idxs[0]):
        rec = dict(MLState.kat_catalog[int(idx)])
        rec['similarityScore'] = round(float(max(0.0, 1.0 - dist)), 4)
        kat_matches.append(rec)

    return hf_matches, kat_matches


def run_inference(payload: dict):
    if not MLState.loaded:
        load_all_artifacts()

    clean = validate_inputs(payload)
    p = clean['protein']
    c = clean['carbs']
    f = clean['fat']
    fib = clean['fiber']
    serving_g = clean['serving_g']

    fib_nan = float('nan') if fib is None else fib

    # 1. Regression prediction + Atwater reference
    reg_df = pd.DataFrame([{
        'protein_g_per_100g': p,
        'carbs_g_per_100g': c,
        'fat_g_per_100g': f,
        'fiber_g_per_100g': fib_nan
    }])
    pred_cal_100g = round(float(max(0.0, MLState.reg.predict(reg_df)[0])), 2)
    pred_cal_serving = round(pred_cal_100g * (serving_g / 100.0), 2)
    atwater_100g = round(4.0 * p + 4.0 * c + 9.0 * f, 2)
    atwater_serving = round(atwater_100g * (serving_g / 100.0), 2)

    # 2. Category classification
    cal_for_clf = clean['calories'] if clean['calories'] is not None else pred_cal_100g
    clf_df = pd.DataFrame([{
        'calories_kcal_per_100g': cal_for_clf,
        'protein_g_per_100g': p,
        'carbs_g_per_100g': c,
        'fat_g_per_100g': f,
        'fiber_g_per_100g': fib_nan
    }])
    probs = MLState.clf.predict_proba(clf_df)[0]
    top_indices = probs.argsort()[::-1][:3]
    top_probs = [
        {
            'category': str(MLState.le.inverse_transform([int(i)])[0]),
            'probability': round(float(probs[i]), 4)
        }
        for i in top_indices
    ]
    top_cat = top_probs[0]['category']
    top_prob = top_probs[0]['probability']
    low_confidence = top_prob < 0.45

    # 3. Similar food retrieval via KNN cosine similarity
    hf_similar, katori_similar = find_similar_foods(cal_for_clf, p, c, f, fib, clean['top_k'])

    # 4. Macro composition share (% of kcal)
    total_macro_kcal = max(1e-6, 4.0 * p + 4.0 * c + 9.0 * f)
    macro_share = {
        'proteinPct': round((4.0 * p / total_macro_kcal) * 100.0, 1),
        'carbsPct': round((4.0 * c / total_macro_kcal) * 100.0, 1),
        'fatPct': round((9.0 * f / total_macro_kcal) * 100.0, 1)
    }

    return {
        'isModelPrediction': True,
        'modelVersion': 'v2.0',
        'datasetSource': 'thebarbellcrew/indian-food-nutrition-5k (cleaned v1.0, 2,305 records)',
        'servingScaledInput': {
            'servingSizeGrams': serving_g,
            'per100g': {'calories': cal_for_clf, 'protein': p, 'carbs': c, 'fat': f, 'fiber': fib},
            'perServing': {
                'calories': round(cal_for_clf * (serving_g / 100.0), 1),
                'protein': round(p * (serving_g / 100.0), 1),
                'carbs': round(c * (serving_g / 100.0), 1),
                'fat': round(f * (serving_g / 100.0), 1),
                'fiber': None if fib is None else round(fib * (serving_g / 100.0), 1)
            }
        },
        'macroEnergyShare': macro_share,
        'categoryPrediction': {
            'predictedCategory': top_cat,
            'topProbability': top_prob,
            'lowConfidenceWarning': (
                f'Low class separation ({round(top_prob*100, 1)}% probability). Nutritional macros alone cannot distinguish '
                'ingredients or veg vs non-veg status; treat as a broad nutritional profile cluster only.'
                if low_confidence else None
            ),
            'topProbabilities': top_probs,
            'modelName': MLState.clf_meta['best_model'],
            'evaluationMetrics': MLState.clf_meta['all_model_results'][MLState.clf_meta['best_model']]['test']
        },
        'calorieEstimation': {
            'predictedCaloriesPer100g': pred_cal_100g,
            'predictedCaloriesPerServing': pred_cal_serving,
            'atwaterFormulaPer100g': atwater_100g,
            'atwaterFormulaPerServing': atwater_serving,
            'servingSizeGrams': serving_g,
            'modelName': MLState.reg_meta['best_model'],
            'evaluationMetrics': MLState.reg_meta['all_model_results'][MLState.reg_meta['best_model']]['test'],
            'note': MLState.reg_meta['note']
        },
        'similarFoods': hf_similar,
        'similarCookedReferences': katori_similar
    }


class MLRequestHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Quiet clean structured logging
        sys.stderr.write(f'[MLServer] {args[0]} {args[1]}\n')

    def _send_json(self, code, data):
        body = json.dumps(data).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/health':
            self._send_json(200 if MLState.loaded else 503, {
                'ok': MLState.loaded,
                'modelsLoaded': MLState.loaded,
                'modelVersion': 'v2.0',
                'uptimeSeconds': round(time.time() - START_TIME, 2),
                'error': MLState.error
            })
            return

        if self.path == '/info':
            self._send_json(200, {
                'artifactsAvailable': MLState.loaded,
                'modelVersion': 'v2.0',
                'classifier': MLState.clf_meta,
                'regressor': MLState.reg_meta,
                'similarity': MLState.sim_meta,
                'datasets': MLState.ds_meta
            })
            return

        self._send_json(404, {'success': False, 'message': 'Not found'})

    def do_POST(self):
        length = int(self.headers.get('Content-Length', 0))
        if length > 65536:
            self._send_json(413, {'success': False, 'message': 'Payload too large'})
            return
        raw = self.rfile.read(length).decode('utf-8') if length > 0 else '{}'
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            self._send_json(400, {'success': False, 'message': 'Invalid JSON payload'})
            return

        if self.path == '/predict':
            try:
                result = run_inference(payload)
                self._send_json(200, {'success': True, 'prediction': result})
            except ValueError as ve:
                self._send_json(400, {'success': False, 'message': str(ve)})
            except Exception as exc:
                self._send_json(500, {'success': False, 'message': f'Inference error: {exc}'})
            return

        if self.path == '/similar':
            try:
                clean = validate_inputs(payload)
                cal = clean['calories']
                if cal is None:
                    cal = round(4.0 * clean['protein'] + 4.0 * clean['carbs'] + 9.0 * clean['fat'], 2)
                hf_sim, kat_sim = find_similar_foods(cal, clean['protein'], clean['carbs'], clean['fat'], clean['fiber'], clean['top_k'])
                self._send_json(200, {
                    'success': True,
                    'similarFoods': hf_sim,
                    'similarCookedReferences': kat_sim
                })
            except ValueError as ve:
                self._send_json(400, {'success': False, 'message': str(ve)})
            except Exception as exc:
                self._send_json(500, {'success': False, 'message': f'Similarity error: {exc}'})
            return

        self._send_json(404, {'success': False, 'message': 'Not found'})


def main():
    port = int(os.environ.get('ML_SERVICE_PORT', '5002'))
    load_all_artifacts()
    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer(('127.0.0.1', port), MLRequestHandler)
    print(f'[MLServer] Loaded v2.0 artifacts ({len(MLState.hf_catalog)} HF + {len(MLState.kat_catalog)} Katori). Listening on http://127.0.0.1:{port}', flush=True)

    def handle_sig(signum, frame):
        try:
            server.server_close()
        except Exception:
            pass
        os._exit(0)

    signal.signal(signal.SIGTERM, handle_sig)
    signal.signal(signal.SIGINT, handle_sig)
    server.serve_forever()


if __name__ == '__main__':
    main()
