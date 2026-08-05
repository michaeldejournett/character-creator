import React, { useState, useMemo } from 'react';
import { useLLMSummary } from '../hooks/useLLMSummary';
import { getProficiencyBonus, getModifier } from '../utils/calculations';

const STATUS_LABEL = {
  generating: '⟳ generating…',
  llm: '✦ AI',
  cached: '✦ AI',
  failed: '',
  extractive: '',
  short: '',
};

/**
 * Renders a feature/trait description with an optional AI mechanical summary.
 * Shows the extractive fallback immediately; upgrades to the LLM version in-place
 * once the model finishes. A "Show original" toggle lets the user compare.
 */
export default function FeatureDescription({ name, text, style, character }) {
  const characterContext = useMemo(() => {
    if (!character) return undefined;
    const { class: cls, level, stats } = character;
    if (!cls && !level) return undefined;
    const prof = getProficiencyBonus(level || 1);
    const mods = stats
      ? [
          `STR ${stats.strength}(${getModifier(stats.strength) >= 0 ? '+' : ''}${getModifier(stats.strength)})`,
          `DEX ${stats.dexterity}(${getModifier(stats.dexterity) >= 0 ? '+' : ''}${getModifier(stats.dexterity)})`,
          `CON ${stats.constitution}(${getModifier(stats.constitution) >= 0 ? '+' : ''}${getModifier(stats.constitution)})`,
          `INT ${stats.intelligence}(${getModifier(stats.intelligence) >= 0 ? '+' : ''}${getModifier(stats.intelligence)})`,
          `WIS ${stats.wisdom}(${getModifier(stats.wisdom) >= 0 ? '+' : ''}${getModifier(stats.wisdom)})`,
          `CHA ${stats.charisma}(${getModifier(stats.charisma) >= 0 ? '+' : ''}${getModifier(stats.charisma)})`,
        ].join(' ')
      : '';
    return `${cls || 'Unknown class'} level ${level || 1}, proficiency bonus +${prof}${mods ? ', ' + mods : ''}`;
  }, [character]);

  const { summary, status } = useLLMSummary(name, text, characterContext);
  const [showOriginal, setShowOriginal] = useState(false);

  if (!text) return null;

  const isAI = status === 'llm' || status === 'cached';
  const displayed = showOriginal ? text : summary;

  return (
    <div data-testid="feature-description">
      <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85em', color: '#374151', ...style }}>
        {displayed}
      </p>
      {isAI && (
        <button
          onClick={() => setShowOriginal((v) => !v)}
          style={toggleBtn}
          title={showOriginal ? 'Show AI summary' : 'Show original text'}
        >
          {showOriginal ? 'Show summary' : 'Show original'}
        </button>
      )}
      {STATUS_LABEL[status] && (
        <span style={statusTag}>{STATUS_LABEL[status]}</span>
      )}
    </div>
  );
}

const toggleBtn = {
  background: 'none', border: 'none', color: '#6b7280',
  fontSize: '0.75em', cursor: 'pointer', padding: '0 0 0 2px',
  textDecoration: 'underline',
};
const statusTag = {
  fontSize: '0.7em', color: '#9ca3af', marginLeft: 4,
};
