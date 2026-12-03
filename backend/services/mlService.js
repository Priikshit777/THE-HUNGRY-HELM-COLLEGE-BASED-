/**
 * ML Service — Persistent Python HTTP Inference Client & Process Manager
 * Uses Node native `http` (avoids undici/Jest `setTypeOfService EINVAL` on Node v26)
 * and safe argument arrays (shell: false) to handle paths with spaces cleanly.
 */

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ML_PORT = Number(process.env.ML_SERVICE_PORT || 5002);
const ML_HOST = '127.0.0.1';

let mlChild = null;
let startPromise = null;

function resolveMlDir() {
  if (process.env.ML_DIR && fs.existsSync(process.env.ML_DIR)) {
    return fs.realpathSync(process.env.ML_DIR);
  }
  const candidates = [
    path.resolve(__dirname, '../../ml'),
    path.resolve(process.cwd(), 'ml'),
    path.resolve(process.cwd(), '../ml')
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'src', 'ml_server.py'))) {
      return fs.realpathSync(dir);
    }
  }
  return path.resolve(__dirname, '../../ml');
}

function resolvePythonExecutable() {
  // Prefer local APFS system/homebrew Python over any slow CloudStorage .venv
  const candidates = [
    process.env.PYTHON_BIN,
    '/opt/homebrew/bin/python3',
    '/usr/local/bin/python3',
    '/usr/bin/python3',
    'python3'
  ].filter(Boolean);

  for (const bin of candidates) {
    if (bin === 'python3' || fs.existsSync(bin)) {
      return bin;
    }
  }
  return 'python3';
}

function httpJsonRequest(method, reqPath, payload = null, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const bodyStr = payload ? JSON.stringify(payload) : null;
    const req = http.request(
      {
        hostname: ML_HOST,
        port: ML_PORT,
        path: reqPath,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {})
        },
        timeout: timeoutMs
      },
      res => {
        let raw = '';
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          let parsed = {};
          try {
            parsed = raw ? JSON.parse(raw) : {};
          } catch (e) {
            return reject(new Error(`Invalid JSON from ML service: ${e.message}`));
          }
          resolve({ status: res.statusCode, data: parsed });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`ML service request timed out after ${timeoutMs}ms`));
    });
    req.on('error', err => reject(err));
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function checkMlHealth() {
  try {
    const { status, data } = await httpJsonRequest('GET', '/health', null, 1500);
    if (status < 200 || status >= 300) return { ok: false, status };
    return data;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function ensureMlServerRunning() {
  const current = await checkMlHealth();
  if (current.ok && current.modelsLoaded) {
    return true;
  }

  if (startPromise) {
    return startPromise;
  }

  startPromise = new Promise((resolve, reject) => {
    const mlDir = resolveMlDir();
    const serverScript = path.join(mlDir, 'src', 'ml_server.py');
    if (!fs.existsSync(serverScript)) {
      startPromise = null;
      return reject(new Error(`ML server script not found at ${serverScript}`));
    }

    const pythonBin = resolvePythonExecutable();
    const env = {
      ...process.env,
      ML_SERVICE_PORT: String(ML_PORT),
      PYTHONUNBUFFERED: '1'
    };

    console.log(`[MLService] Starting persistent ML server via ${pythonBin} "${serverScript}"`);
    const child = spawn(pythonBin, [serverScript], {
      cwd: mlDir,
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    mlChild = child;

    let stderrBuf = '';
    child.stdout.on('data', chunk => {
      const msg = chunk.toString().trim();
      if (msg) console.log(msg);
    });
    child.stderr.on('data', chunk => {
      stderrBuf += chunk.toString();
      if (stderrBuf.length > 4000) stderrBuf = stderrBuf.slice(-2000);
    });

    child.on('exit', code => {
      if (mlChild === child) mlChild = null;
      if (code !== 0 && code !== null) {
        console.error(`[MLService] Python ML server exited with code ${code}: ${stderrBuf}`);
      }
    });

    const deadline = Date.now() + 20000;
    const poll = async () => {
      const h = await checkMlHealth();
      if (h.ok && h.modelsLoaded) {
        startPromise = null;
        return resolve(true);
      }
      if (Date.now() > deadline) {
        startPromise = null;
        return reject(new Error(`ML server startup timed out (${stderrBuf || h.error || 'unknown error'})`));
      }
      const t = setTimeout(poll, 250);
      if (t.unref) t.unref();
    };
    const t0 = setTimeout(poll, 300);
    if (t0.unref) t0.unref();
  });

  return startPromise;
}

function stopMlServer() {
  if (mlChild) {
    try {
      mlChild.kill('SIGTERM');
    } catch (e) { /* ignore */ }
    mlChild = null;
  }
}

function getModelInfo() {
  const mlDir = resolveMlDir();
  const clfMetaPath = path.join(mlDir, 'artifacts', 'food_classifier_metadata.json');
  const regMetaPath = path.join(mlDir, 'artifacts', 'calorie_regressor_metadata.json');
  const simMetaPath = path.join(mlDir, 'artifacts', 'similarity_metadata.json');
  const dsMetaPath = path.join(mlDir, 'data', 'processed', 'dataset_metadata.json');

  return {
    artifactsAvailable: fs.existsSync(clfMetaPath) && fs.existsSync(regMetaPath),
    mlDir,
    pythonExecutable: resolvePythonExecutable(),
    serviceUrl: `http://${ML_HOST}:${ML_PORT}`,
    classifier: fs.existsSync(clfMetaPath) ? JSON.parse(fs.readFileSync(clfMetaPath, 'utf-8')) : null,
    regressor: fs.existsSync(regMetaPath) ? JSON.parse(fs.readFileSync(regMetaPath, 'utf-8')) : null,
    similarity: fs.existsSync(simMetaPath) ? JSON.parse(fs.readFileSync(simMetaPath, 'utf-8')) : null,
    datasets: fs.existsSync(dsMetaPath) ? JSON.parse(fs.readFileSync(dsMetaPath, 'utf-8')) : null
  };
}

async function callMlEndpoint(endpointPath, payload) {
  await ensureMlServerRunning();
  const { status, data } = await httpJsonRequest('POST', endpointPath, payload, 8000);
  if (status < 200 || status >= 300) {
    const err = new Error(data.message || `ML service HTTP ${status}`);
    err.statusCode = status >= 400 && status < 500 ? status : 502;
    throw err;
  }
  return data;
}

async function runPrediction(payload) {
  const data = await callMlEndpoint('/predict', payload);
  return data.prediction;
}

async function findSimilarFoods(payload) {
  return await callMlEndpoint('/similar', payload);
}

module.exports = {
  getModelInfo,
  runPrediction,
  findSimilarFoods,
  checkMlHealth,
  ensureMlServerRunning,
  stopMlServer,
  resolveMlDir,
  resolvePythonExecutable
};
