// @mlc-ai/web-llm is ~6MB of the built bundle and is only needed once a user
// actually turns summaries on. It is imported inside getEngine() instead of at
// module scope so visitors who never enable the feature never download it.
// Everything else in this module (capability checks, model list, listeners) is
// synchronous and stays in the main chunk.

export class WebLLMUnavailableError extends Error {
  constructor() {
    super('WebGPU is not available in this browser.');
    this.name = 'WebLLMUnavailableError';
  }
}

export const MODELS = {
  '3b': {
    id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',
    label: 'Llama 3.2 3B (Recommended)',
  },
  '1.5b': {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 1.5B (Low VRAM)',
  },
};

export function isWebGPUSupported() {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

// Singleton state
let _engine = null;
let _modelId = null;
let _loading = false;
let _failed = false; // true after a load attempt that crashed (OOM, device lost, etc.)
let _progressListeners = new Set();
let _readyListeners = new Set();

export function onProgress(fn) {
  _progressListeners.add(fn);
  return () => _progressListeners.delete(fn);
}

/** Subscribe to model-ready events (fires each time the model finishes loading). */
export function onModelReady(fn) {
  _readyListeners.add(fn);
  return () => _readyListeners.delete(fn);
}

function emitProgress(report) {
  for (const fn of _progressListeners) {
    try {
      fn(report);
    } catch (_) {
      /* ignore */
    }
  }
}

function emitModelReady() {
  for (const fn of _readyListeners) {
    try {
      fn();
    } catch (_) {
      /* ignore */
    }
  }
}

/**
 * Lazily initialize the MLC engine for the given model key ('3b' | '1.5b').
 * Subsequent calls with the same model return the cached engine immediately.
 */
export async function getEngine(modelKey = '3b') {
  if (!isWebGPUSupported()) throw new WebLLMUnavailableError();

  const modelId = MODELS[modelKey]?.id;
  if (!modelId) throw new Error(`Unknown model key: ${modelKey}`);

  if (_engine && _modelId === modelId && !_failed) return _engine;

  // If already loading, wait for it
  if (_loading) {
    await new Promise((resolve) => {
      const off = onProgress((r) => {
        if (r.progress >= 1) {
          off();
          resolve();
        }
      });
    });
    if (_engine && _modelId === modelId && !_failed) return _engine;
  }

  _loading = true;
  _failed = false;
  _engine = null;
  try {
    const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
    _engine = await CreateMLCEngine(modelId, {
      initProgressCallback: (report) => emitProgress(report),
    });
    _modelId = modelId;
    emitModelReady();
    return _engine;
  } catch (err) {
    _failed = true;
    _engine = null;
    _modelId = null;
    throw err;
  } finally {
    _loading = false;
  }
}

export async function unloadEngine() {
  if (_engine) {
    try {
      await _engine.unload();
    } catch (_) {
      /* ignore */
    }
  }
  _engine = null;
  _modelId = null;
  _failed = false;
}

export function isReady() {
  return _engine !== null && !_failed;
}

export function hasFailed() {
  return _failed;
}
