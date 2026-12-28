import React from 'react';
import { Trophy, RotateCcw, Users } from 'lucide-react';
import { AVATAR_OPTIONS } from '../game/boardData';
import { PlayerState } from '../game/types';

interface VictoryModalProps {
  winner: PlayerState;
  players: PlayerState[];
  onPlayAgain: () => void;
  onChangePlayers: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  winner,
  players,
  onPlayAgain,
  onChangePlayers,
}) => {
  const getEmoji = (avatar: string) =>
    AVATAR_OPTIONS.find((a) => a.id === avatar)?.emoji ?? '🔦';

  return (
    <div className="victory-overlay">
      <div className="victory-card">
        <div className="victory-crown">
          <Trophy size={46} />
        </div>
        <h2 className="spooky-title victory-title">{winner.name} Wins!</h2>
        <p className="victory-subtitle">
          {getEmoji(winner.avatar)} Slammed the Ghost&apos;s Coffin shut and escaped Ghost Castle!
        </p>

        <div className="victory-stats">
          {players.map((p) => (
            <div key={p.id} className="stat-row">
              <span className="stat-player">
                <span>{getEmoji(p.avatar)}</span>
                <strong style={{ color: p.color }}>{p.name}</strong>
              </span>
              <span className="stat-badges">
                <span>👻 Spooked: {p.timesSpooked}</span>
                <span>✨ Items: {p.itemsUsed}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="victory-actions">
          <button type="button" className="start-game-btn" onClick={onPlayAgain}>
            <RotateCcw size={18} />
            Play Again
          </button>
          <button type="button" className="secondary-btn" onClick={onChangePlayers}>
            <Users size={18} />
            Change Players
          </button>
        </div>
      </div>
    </div>
  );
};
