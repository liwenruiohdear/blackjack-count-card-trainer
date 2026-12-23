interface BackOffModalProps {
  reasons: string[];
  ruleShortLabel: string;
  onDismissContinue: () => void;
  onFreshTable: () => void;
}

export function BackOffModal({
  reasons,
  ruleShortLabel,
  onDismissContinue,
  onFreshTable,
}: BackOffModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="El Cortez Pit Boss Back-Off">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2>El Cortez Pit Boss Back-Off!</h2>
            <p>
              Pit Heat hit 100% on {ruleShortLabel}. El Cortez is famous for sweating sharp
              bet-spread jumps — especially in the Double-Deck pit.
            </p>
          </div>
          <span className="badge badge-error">Heat 100%</span>
        </div>

        <div style={{ marginBottom: 18 }}>
          <div className="field-label" style={{ marginBottom: 8 }}>
            What drew scrutiny:
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-primary)', fontSize: 13 }}>
            {(reasons.length > 0
              ? reasons
              : ['Consistent wager increases correlated with favorable True Counts.']
            ).map((r, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                {r}
              </li>
            ))}
          </ul>
        </div>

        <div className="feedback-banner info" style={{ marginBottom: 18 }}>
          <span>
            Non-destructive alert: you can dismiss this warning to finish your practice Shoe
            (Pit Heat cools to 60%), or move to a fresh table.
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={onDismissContinue}>
            Dismiss &amp; Continue Shoe
          </button>
          <button type="button" className="btn btn-primary" onClick={onFreshTable}>
            Move to Fresh Table
          </button>
        </div>
      </div>
    </div>
  );
}
