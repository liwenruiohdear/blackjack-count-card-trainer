import { useState } from 'react';
import {
  CROSS_PRESET_DIFF_CELLS,
  DIFF_CELL_KEY_SET,
  getCellCode,
  HARD_ROW_KEYS,
  PAIR_ROW_KEYS,
  ROW_LABELS,
  SOFT_ROW_KEYS,
} from '../engine/basicStrategy.ts';
import { DEALER_UPCARDS, RULE_PRESET_IDS, RULE_PRESETS } from '../engine/rules.ts';
import type { RulePresetId, StrategyCategory } from '../engine/types.ts';

interface StrategyChartDrawerProps {
  activePresetId: RulePresetId;
  onClose: () => void;
}

export function StrategyChartDrawer({
  activePresetId,
  onClose,
}: StrategyChartDrawerProps) {
  const [selectedPreset, setSelectedPreset] = useState<RulePresetId>(activePresetId);
  const [highlightDiffs, setHighlightDiffs] = useState(true);

  const renderSection = (
    title: string,
    category: StrategyCategory,
    rowKeys: readonly string[]
  ) => (
    <div style={{ marginBottom: 18 }}>
      <div className="field-label" style={{ marginBottom: 8 }}>
        {title}
      </div>
      <div className="strategy-table-wrap">
        <table className="strategy-table">
          <thead>
            <tr>
              <th style={{ textAlign: 'left' }}>Hand</th>
              {DEALER_UPCARDS.map((u) => (
                <th key={u}>{u}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowKeys.map((rk) => (
              <tr key={rk}>
                <td className="row-head">{ROW_LABELS[rk]}</td>
                {DEALER_UPCARDS.map((u) => {
                  const code = getCellCode(selectedPreset, category, rk, u);
                  const isDiff = DIFF_CELL_KEY_SET.has(`${rk}:${u}`);
                  return (
                    <td
                      key={u}
                      className={`strategy-cell code-${code} ${
                        highlightDiffs && isDiff ? 'diff-highlight' : ''
                      } ${highlightDiffs && !isDiff ? 'dimmed' : ''}`}
                      title={
                        isDiff
                          ? `Differs across presets — 2D NDAS: ${getCellCode('2D_H17_NDAS', category, rk, u)} | 2D DAS: ${getCellCode('2D_H17_DAS', category, rk, u)} | 6D DAS: ${getCellCode('6D_H17_DAS', category, rk, u)}`
                          : `${ROW_LABELS[rk]} vs ${u}: ${code}`
                      }
                    >
                      {code}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Basic Strategy Reference Chart"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="modal-header">
          <div>
            <h2>Basic Strategy Reference</h2>
            <p>Pure H17, 3:2, No Surrender — zero count deviations. Always decline Insurance.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close <span className="kbd-hint">G</span>
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 16,
          }}
        >
          <div className="segmented">
            {RULE_PRESET_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className={selectedPreset === id ? 'active' : ''}
                onClick={() => setSelectedPreset(id)}
              >
                {RULE_PRESETS[id].shortLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-sm ${highlightDiffs ? 'btn-primary' : ''}`}
            onClick={() => setHighlightDiffs((v) => !v)}
          >
            {highlightDiffs ? 'Showing 10 Diff Cells' : 'Highlight Diffs'}
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 16,
            fontSize: 11,
          }}
        >
          <span className="strategy-cell code-H" style={{ padding: '3px 8px' }}>
            H = Hit
          </span>
          <span className="strategy-cell code-S" style={{ padding: '3px 8px' }}>
            S = Stand
          </span>
          <span className="strategy-cell code-Dh" style={{ padding: '3px 8px' }}>
            Dh = Double (else Hit)
          </span>
          <span className="strategy-cell code-Ds" style={{ padding: '3px 8px' }}>
            Ds = Double (else Stand)
          </span>
          <span className="strategy-cell code-P" style={{ padding: '3px 8px' }}>
            P = Split
          </span>
        </div>

        {renderSection('Hard Totals', 'hard', HARD_ROW_KEYS)}
        {renderSection('Soft Totals', 'soft', SOFT_ROW_KEYS)}
        {renderSection('Pairs', 'pair', PAIR_ROW_KEYS)}

        <div className="panel" style={{ padding: 14 }}>
          <div className="field-label" style={{ marginBottom: 10 }}>
            All 10 Cells That Differ Across El Cortez Presets
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Matchup</th>
                  <th>2D NDAS</th>
                  <th>2D DAS</th>
                  <th>6D DAS</th>
                  <th>Why</th>
                </tr>
              </thead>
              <tbody>
                {CROSS_PRESET_DIFF_CELLS.map((d) => (
                  <tr key={`${d.rowKey}:${d.dealerUpcard}`}>
                    <td className="mono" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {d.rowLabel} vs {d.dealerUpcard}
                    </td>
                    <td className="mono">{d.codes['2D_H17_NDAS']}</td>
                    <td className="mono">{d.codes['2D_H17_DAS']}</td>
                    <td className="mono">{d.codes['6D_H17_DAS']}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {d.rationale}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
