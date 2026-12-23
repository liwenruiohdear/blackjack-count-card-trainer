interface DiscardTrayProps {
  discardedCards: number;
  totalCards: number;
  decks: number;
  showTicks: boolean;
  showLabelCount?: boolean;
  large?: boolean;
}

export function DiscardTray({
  discardedCards,
  totalCards,
  decks,
  showTicks,
  showLabelCount = false,
  large = false,
}: DiscardTrayProps) {
  const pct = Math.min(100, Math.max(0, (discardedCards / Math.max(1, totalCards)) * 100));
  const halfDeckSteps = decks * 2;
  const ticks: number[] = [];
  if (showTicks) {
    for (let i = 1; i < halfDeckSteps; i += 1) {
      // Skip intermediate ticks on 6D so labels stay crisp
      if (decks === 6 && i % 2 !== 0 && !large) continue;
      ticks.push(i);
    }
  }

  return (
    <div className="tray-widget">
      <div className="tray-label">Discard Tray</div>
      <div
        className={`discard-tray ${large ? 'large' : ''}`}
        aria-label={`Discard tray holding ${discardedCards} of ${totalCards} cards`}
      >
        <div className="discard-stack" style={{ height: `${pct}%` }} />
        {showTicks &&
          ticks.map((halfStep) => {
            const bottomPct = (halfStep / halfDeckSteps) * 100;
            const decksRemaining = decks - halfStep * 0.5;
            return (
              <div
                key={halfStep}
                className="tray-tick"
                style={{ bottom: `${bottomPct}%` }}
              >
                <span>{decksRemaining.toFixed(1)}d left</span>
              </div>
            );
          })}
      </div>
      {showLabelCount && (
        <div className="tray-sublabel">
          {discardedCards}/{totalCards} in tray
        </div>
      )}
    </div>
  );
}
