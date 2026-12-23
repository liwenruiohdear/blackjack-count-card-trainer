import { useState, type FormEvent } from 'react';
import type { CountCheckpointGrade } from '../engine/types.ts';

interface CountCheckpointModalProps {
  reason: 'interval' | 'end_of_shoe' | 'casino_mid' | 'manual';
  onSubmit: (rc: number, tc: number, decks?: number) => CountCheckpointGrade;
  onClose: () => void;
  requireDecksInput?: boolean;
}

const REASON_TITLES: Record<CountCheckpointModalProps['reason'], string> = {
  interval: 'Count Checkpoint',
  end_of_shoe: 'End-of-Shoe Count Audit',
  casino_mid: 'Mid-Shoe Count Audit',
  manual: 'Check Your Count',
};

export function CountCheckpointModal({
  reason,
  onSubmit,
  onClose,
  requireDecksInput = false,
}: CountCheckpointModalProps) {
  const [rcInput, setRcInput] = useState('0');
  const [tcInput, setTcInput] = useState('0');
  const [decksInput, setDecksInput] = useState('1.5');
  const [grade, setGrade] = useState<CountCheckpointGrade | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const rc = Number.parseInt(rcInput, 10);
    const tc = Number.parseInt(tcInput, 10);
    const decks = requireDecksInput ? Number.parseFloat(decksInput) : undefined;
    if (Number.isNaN(rc) || Number.isNaN(tc)) return;
    const res = onSubmit(rc, tc, decks);
    setGrade(res);
  };

  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={REASON_TITLES[reason]}>
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2>{REASON_TITLES[reason]}</h2>
            <p>
              {reason === 'end_of_shoe'
                ? 'Cut Card reached — submit your final Hi-Lo Running Count and floored True Count.'
                : 'Enter the observable Running Count (excluding hidden Hole Cards & burn card) and floored True Count.'}
            </p>
          </div>
          {!grade && reason !== 'casino_mid' && reason !== 'end_of_shoe' && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              Skip
            </button>
          )}
        </div>

        {!grade ? (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="two-col" style={{ gap: 12 }}>
              <div className="field-group">
                <label className="field-label" htmlFor="cp-rc">
                  Running Count (RC)
                </label>
                <input
                  id="cp-rc"
                  type="number"
                  step={1}
                  autoFocus
                  className="field-input mono"
                  value={rcInput}
                  onChange={(e) => setRcInput(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="cp-tc">
                  True Count (floored integer)
                </label>
                <input
                  id="cp-tc"
                  type="number"
                  step={1}
                  className="field-input mono"
                  value={tcInput}
                  onChange={(e) => setTcInput(e.target.value)}
                />
              </div>
            </div>

            {requireDecksInput && (
              <div className="field-group">
                <label className="field-label" htmlFor="cp-decks">
                  Estimated Remaining Decks (0.5 step)
                </label>
                <input
                  id="cp-decks"
                  type="number"
                  step={0.5}
                  min={0.5}
                  max={6}
                  className="field-input mono"
                  value={decksInput}
                  onChange={(e) => setDecksInput(e.target.value)}
                />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button type="submit" className="btn btn-primary" id="cp-submit-btn">
                Check Count
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="kpi-grid" style={{ marginBottom: 0 }}>
              <div className="kpi-tile">
                <div className="kpi-label">Running Count</div>
                <div className={`kpi-value ${grade.rcExact ? 'pos' : 'neg'}`}>
                  {sign(grade.actualRC)}
                </div>
                <div className="kpi-sub">
                  You entered {sign(grade.submittedRC)}{' '}
                  {grade.rcExact ? '✓ Exact' : `(off by ${sign(grade.rcError)})`}
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">Floored True Count</div>
                <div
                  className={`kpi-value ${
                    grade.tcExact ? 'pos' : grade.tcWithinHalfDeckTolerance ? 'gold' : 'neg'
                  }`}
                >
                  {sign(grade.actualTC)}
                </div>
                <div className="kpi-sub">
                  You entered {sign(grade.submittedTC)}{' '}
                  {grade.tcExact
                    ? '✓ Exact'
                    : grade.tcWithinHalfDeckTolerance
                      ? '≈ Within ±0.5d tray band'
                      : `(off by ${sign(grade.tcError)})`}
                </div>
              </div>
            </div>

            <div
              className={`feedback-banner ${grade.rcExact && grade.tcExact ? 'success' : 'info'}`}
              style={{ marginBottom: 0 }}
            >
              <span>{grade.breakdown}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                autoFocus
                onClick={onClose}
                id="cp-continue-btn"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
