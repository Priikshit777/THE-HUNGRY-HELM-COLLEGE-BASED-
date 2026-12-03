"""
Standalone CLI Inference Helper (reuses ml_server.run_inference)
"""
import sys
import json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ml_server import run_inference  # noqa: E402


def predict(payload: dict):
    return run_inference(payload)


if __name__ == '__main__':
    raw = sys.argv[1] if len(sys.argv) > 1 else sys.stdin.read()
    data = json.loads(raw or '{}')
    print(json.dumps(predict(data)))
