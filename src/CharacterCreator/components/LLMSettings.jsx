import { useState, useEffect, useRef } from 'react';
import {
  isWebGPUSupported,
  getEngine,
  unloadEngine,
  onProgress,
  isReady,
  MODELS,
} from '../../services/webllm/engine';
import { clearCache } from '../../services/webllm/summaryCache';

function getStored(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function setStored(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

/**
 * Settings panel (rendered inline or as a slide-over) for WebLLM AI summaries.
 * Manages the enabled toggle, model picker, load progress, and cache controls.
 *
 * @param {{ onClose: () => void }} props
 */
export default function LLMSettings({ onClose }) {
  const webGPU = isWebGPUSupported();
  const [enabled, setEnabled] = useState(() => getStored('dnd5e_llm_enabled', 'false') === 'true');
  const [modelKey, setModelKey] = useState(() => getStored('dnd5e_llm_model', '3b'));
  const [progress, setProgress] = useState(isReady() ? 1 : 0);
  const [loadText, setLoadText] = useState(isReady() ? 'Model ready' : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const offRef = useRef(null);

  useEffect(() => {
    offRef.current = onProgress((report) => {
      const done = (report.progress ?? 0) >= 1;
      setProgress(report.progress ?? 0);
      setLoadText(done ? 'Model ready' : (report.text ?? ''));
      if (done) setLoading(false);
    });
    return () => offRef.current?.();
  }, []);

  function handleToggle(e) {
    const val = e.target.checked;
    setEnabled(val);
    setStored('dnd5e_llm_enabled', String(val));
    if (!val) {
      unloadEngine();
      setProgress(0);
      setLoadText('');
    }
  }

  function handleModelChange(e) {
    const key = e.target.value;
    setModelKey(key);
    setStored('dnd5e_llm_model', key);
    // Reload if engine is already running with a different model
    if (isReady()) {
      unloadEngine();
      setProgress(0);
      setLoadText('Model unloaded — click "Load Model" to reload with new selection.');
    }
  }

  async function handleLoad() {
    setError('');
    setLoading(true);
    setProgress(0);
    setLoadText('Starting download...');
    try {
      await getEngine(modelKey);
    } catch (err) {
      setError(err.message || 'Failed to load model.');
      setLoading(false);
    }
  }

  function handleUnload() {
    unloadEngine();
    setProgress(0);
    setLoadText('Model unloaded.');
  }

  function handleClearCache() {
    clearCache();
    setLoadText('Summary cache cleared.');
  }

  const pct = Math.round(progress * 100);

  return (
    <div style={overlay}>
      <div style={panel}>
        <div style={panelHeader}>
          <h3 style={{ margin: 0 }}>AI Feature Summaries</h3>
          <button onClick={onClose} style={closeBtn} aria-label="Close">
            ✕
          </button>
        </div>

        {!webGPU && (
          <div style={warningBox}>
            Your browser does not support WebGPU. AI summaries are unavailable. Try Chrome 113+ or
            Edge 113+ on desktop.
          </div>
        )}

        <div style={row}>
          <label style={toggleLabel}>
            <input type="checkbox" checked={enabled} onChange={handleToggle} disabled={!webGPU} />{' '}
            Enable AI summaries
          </label>
        </div>

        <div style={row}>
          <label>Model:</label>
          <select
            value={modelKey}
            onChange={handleModelChange}
            disabled={!webGPU || !enabled}
            style={select}
          >
            {Object.entries(MODELS).map(([key, m]) => (
              <option key={key} value={key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {enabled && webGPU && (
          <div style={row}>
            {!isReady() ? (
              <button onClick={handleLoad} disabled={loading} style={actionBtn}>
                {loading ? 'Loading...' : 'Load Model'}
              </button>
            ) : (
              <button onClick={handleUnload} style={{ ...actionBtn, background: '#666' }}>
                Unload Model
              </button>
            )}
          </div>
        )}

        {(loading || progress > 0) && (
          <div style={progressSection}>
            <div style={progressBar}>
              <div style={{ ...progressFill, width: `${pct}%` }} />
            </div>
            <div style={{ fontSize: '0.75rem', color: '#888', marginTop: 4 }}>
              {pct}% — {loadText}
            </div>
          </div>
        )}

        {error && <div style={errorBox}>{error}</div>}

        <hr style={{ borderColor: '#333', margin: '1rem 0' }} />

        <div style={row}>
          <button
            onClick={handleClearCache}
            style={{ ...actionBtn, background: '#555', fontSize: '0.8rem' }}
          >
            Clear Summary Cache
          </button>
          <span style={{ fontSize: '0.75rem', color: '#888', marginLeft: 8 }}>
            Summaries are cached in localStorage to avoid re-generating.
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Inline styles (no extra CSS file needed) ──────────────────────────────────

const overlay = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.6)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};
const panel = {
  background: '#1a1a2e',
  color: '#e0e0e0',
  borderRadius: 8,
  padding: '1.5rem',
  width: 420,
  maxWidth: '95vw',
  maxHeight: '90vh',
  overflowY: 'auto',
  boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
};
const panelHeader = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: '1rem',
};
const closeBtn = {
  background: 'none',
  border: 'none',
  color: '#aaa',
  fontSize: '1.2rem',
  cursor: 'pointer',
  lineHeight: 1,
};
const warningBox = {
  background: '#3d2020',
  border: '1px solid #8b3a3a',
  borderRadius: 4,
  padding: '0.75rem',
  marginBottom: '1rem',
  fontSize: '0.85rem',
  color: '#ffaaaa',
};
const row = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  marginBottom: '0.75rem',
  flexWrap: 'wrap',
};
const toggleLabel = { display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' };
const select = {
  background: '#2a2a3e',
  color: '#e0e0e0',
  border: '1px solid #444',
  borderRadius: 4,
  padding: '4px 8px',
};
const actionBtn = {
  background: '#4a4a8a',
  color: '#fff',
  border: 'none',
  borderRadius: 4,
  padding: '6px 14px',
  cursor: 'pointer',
  fontSize: '0.85rem',
};
const progressSection = { marginBottom: '0.75rem' };
const progressBar = {
  height: 8,
  background: '#333',
  borderRadius: 4,
  overflow: 'hidden',
};
const progressFill = {
  height: '100%',
  background: '#6a6aff',
  borderRadius: 4,
  transition: 'width 0.3s ease',
};
const errorBox = {
  background: '#3d2020',
  border: '1px solid #8b3a3a',
  borderRadius: 4,
  padding: '0.5rem',
  fontSize: '0.85rem',
  color: '#ffaaaa',
  marginBottom: '0.75rem',
};
