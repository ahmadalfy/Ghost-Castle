import React from 'react';
import { X } from 'lucide-react';
import { DiceRollResult } from '../game/types';

export interface CenterCallout {
  emoji: string;
  title: string;
  subtitle: string;
  tone: 'spooky' | 'magic' | 'info';
  durationMs?: number;
}

export interface DiceOverlayState {
  status: 'rolling' | 'landed';
  result: DiceRollResult | null;
  boostBonus?: number;
}

interface HauntedDiceOverlayProps {
  dice: DiceOverlayState | null;
  callout: CenterCallout | null;
  onDismissCallout?: () => void;
}

/**
 * Exact 3D cube rotations so the winning face faces directly toward the player.
 * Face layout:
 *  1 = front  (rotateY(0deg))
 *  2 = right  (rotateY(90deg)  -> show with rotateY(-90deg))
 *  3 = top    (rotateX(90deg)  -> show with rotateX(-90deg))
 *  4 = bottom (rotateX(-90deg) -> show with rotateX(90deg))
 *  5 = left   (rotateY(-90deg) -> show with rotateY(90deg))
 *  6 = back   (rotateY(180deg) -> show with rotateY(180deg)) [GHOST FACE!]
 */
function getLandedTransform(result: DiceRollResult): string {
  if (result.kind === 'ghost') {
    return 'rotateX(360deg) rotateY(540deg)';
  }
  switch (result.value) {
    case 1:
      return 'rotateX(360deg) rotateY(360deg)';
    case 2:
      return 'rotateX(360deg) rotateY(270deg)';
    case 3:
      return 'rotateX(270deg) rotateY(360deg)';
    case 4:
      return 'rotateX(450deg) rotateY(360deg)';
    case 5:
      return 'rotateX(360deg) rotateY(450deg)';
    default:
      return 'rotateX(360deg) rotateY(360deg)';
  }
}

const PipGrid: React.FC<{ count: number }> = ({ count }) => {
  // 3x3 grid indices (0..8) for classic die pip layouts
  const layouts: Record<number, number[]> = {
    1: [4],
    2: [2, 6],
    3: [2, 4, 6],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
  };
  const active = layouts[count] ?? [4];
  return (
    <div className="pip-grid">
      {Array.from({ length: 9 }).map((_, idx) => (
        <span key={idx} className={active.includes(idx) ? 'pip active' : 'pip'} />
      ))}
    </div>
  );
};

export const HauntedDiceOverlay: React.FC<HauntedDiceOverlayProps> = ({
  dice,
  callout,
  onDismissCallout,
}) => {
  if (!dice && !callout) return null;

  return (
    <div className="center-overlay-layer" aria-live="polite">
      {dice && (
        <div className="dice-stage">
          <div className="dice-scene">
            <div
              className={`dice-cube ${dice.status === 'rolling' ? 'is-rolling' : 'is-landed'} ${
                dice.status === 'landed' && dice.result?.kind === 'ghost' ? 'is-ghost-hit' : ''
              }`}
              style={
                dice.status === 'landed' && dice.result
                  ? { transform: getLandedTransform(dice.result) }
                  : undefined
              }
            >
              <div className="dice-face face-1">
                <PipGrid count={1} />
              </div>
              <div className="dice-face face-2">
                <PipGrid count={2} />
              </div>
              <div className="dice-face face-3">
                <PipGrid count={3} />
              </div>
              <div className="dice-face face-4">
                <PipGrid count={4} />
              </div>
              <div className="dice-face face-5">
                <PipGrid count={5} />
              </div>
              <div className="dice-face face-6 face-ghost">
                <span className="ghost-face-emoji">👻</span>
                <span className="ghost-face-label">SKULL!</span>
              </div>
            </div>
          </div>

          {dice.status === 'landed' && dice.result && (
            <div
              className={`dice-result-badge ${
                dice.result.kind === 'ghost' ? 'tone-spooky' : 'tone-info'
              }`}
            >
              {dice.result.kind === 'ghost' ? (
                <>
                  <div className="callout-title">👻 GHOST ROLLED!</div>
                  <div className="callout-sub">Dropping the Glowing Skull into the tower!</div>
                </>
              ) : (
                <>
                  <div className="callout-title">
                    🎲 Rolled a {dice.result.value}!
                    {dice.boostBonus ? ` (+${dice.boostBonus} ⚡)` : ''}
                  </div>
                  <div className="callout-sub">
                    Move {dice.result.value + (dice.boostBonus ?? 0)} space
                    {dice.result.value + (dice.boostBonus ?? 0) === 1 ? '' : 's'}!
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {!dice && callout && (
        <div
          className={`center-callout-card tone-${callout.tone} is-interactive`}
          role="status"
        >
          {onDismissCallout && (
            <button
              type="button"
              className="callout-close-btn"
              onClick={onDismissCallout}
              aria-label="Close card"
            >
              <X size={18} />
            </button>
          )}
          <div className="callout-big-emoji">{callout.emoji}</div>
          <div className="callout-title">{callout.title}</div>
          <div className="callout-sub">{callout.subtitle}</div>
          {onDismissCallout && (
            <button
              type="button"
              className="callout-continue-btn"
              onClick={onDismissCallout}
            >
              Continue
            </button>
          )}
          {callout.durationMs && (
            <div className="callout-timer-track">
              <div
                className="callout-timer-bar"
                style={{ animationDuration: `${callout.durationMs}ms` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
