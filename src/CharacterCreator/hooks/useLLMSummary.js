import { useState, useEffect, useRef } from 'react';
import { isWebGPUSupported, isReady, onModelReady } from '../../services/webllm/engine';
import { makeCacheKey, getCached } from '../../services/webllm/summaryCache';
import { summarizeMechanically } from '../../services/webllm/summarizer';
import { extractiveSummary } from '../utils/summarizeFeatures';

const MIN_LENGTH_FOR_SUMMARY = 80;

// Read the persisted LLM-enabled preference
function isLLMEnabled() {
  try {
    return localStorage.getItem('dnd5e_llm_enabled') === 'true';
  } catch {
    return false;
  }
}

function getModelKey() {
  try {
    return localStorage.getItem('dnd5e_llm_model') || '3b';
  } catch {
    return '3b';
  }
}

/**
 * Returns a mechanical summary for a D&D feature/trait.
 *
 * Status values:
 *   'short'      - text is already short, returned as-is
 *   'extractive' - LLM unavailable or not enabled; extractive fallback used
 *   'cached'     - LLM summary loaded from localStorage instantly
 *   'generating' - LLM call in-flight; currently showing extractive text
 *   'llm'        - LLM summary done
 *   'failed'     - LLM call errored; showing extractive fallback
 */
export function useLLMSummary(featureName, text, characterContext) {
  // Tracks whether the engine is ready — updates when model finishes loading
  const [engineReady, setEngineReady] = useState(isReady);

  useEffect(() => {
    // Re-subscribe on each render in case model was unloaded and reloaded
    return onModelReady(() => setEngineReady(true));
  }, []);

  const [summary, setSummary] = useState(() => {
    if (!text || text.length < MIN_LENGTH_FOR_SUMMARY) return text || '';
    // Check cache synchronously before first render
    if (isLLMEnabled() && isWebGPUSupported()) {
      const key = makeCacheKey(getModelKey(), featureName, text);
      const cached = getCached(key);
      if (cached) return cached;
    }
    return extractiveSummary(text, 300);
  });

  const [status, setStatus] = useState(() => {
    if (!text || text.length < MIN_LENGTH_FOR_SUMMARY) return 'short';
    if (!isLLMEnabled() || !isWebGPUSupported()) return 'extractive';
    const key = makeCacheKey(getModelKey(), featureName, text);
    return getCached(key) ? 'cached' : 'generating';
  });

  const abortRef = useRef(null);

  useEffect(() => {
    if (!text || text.length < MIN_LENGTH_FOR_SUMMARY) return;
    if (!isLLMEnabled() || !isWebGPUSupported() || !engineReady) return;

    const modelKey = getModelKey();
    const key = makeCacheKey(modelKey, featureName, text);
    if (getCached(key)) {
      setSummary(getCached(key));
      setStatus('cached');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus('generating');

    summarizeMechanically(featureName, text, modelKey, controller.signal, characterContext)
      .then((result) => {
        if (!controller.signal.aborted) {
          setSummary(result);
          setStatus('llm');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          console.warn('LLM summary failed, using extractive fallback:', err);
          setStatus('failed');
        }
      });

    return () => controller.abort();
  }, [featureName, text, engineReady, characterContext]);

  return { summary, status };
}
