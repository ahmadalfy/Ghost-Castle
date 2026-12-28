import React, { useState } from 'react';
import { Ghost, Sparkles, Users, Play, Box } from 'lucide-react';
import { AVATAR_OPTIONS, PLAYER_COLORS } from '../game/boardData';
import { CharacterAvatar, GameMode, PlayerConfig } from '../game/types';
import { soundEngine } from '../game/soundEngine';

export type BoardViewMode = '3d' | '2d';

interface SetupScreenProps {
  onStartGame: (players: PlayerConfig[], mode: GameMode, viewMode: BoardViewMode) => void;
  onBackToLobby?: () => void;
}

const DEFAULT_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];

export const SetupScreen: React.FC<SetupScreenProps> = ({ onStartGame, onBackToLobby }) => {
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [mode, setMode] = useState<GameMode>('magic');
  const [viewMode, setViewMode] = useState<BoardViewMode>('3d');
  const [configs, setConfigs] = useState<PlayerConfig[]>([
    { id: 'p1', name: 'Player 1', avatar: 'explorer', color: PLAYER_COLORS[0] },
    { id: 'p2', name: 'Player 2', avatar: 'wizard', color: PLAYER_COLORS[1] },
    { id: 'p3', name: 'Player 3', avatar: 'cat', color: PLAYER_COLORS[2] },
    { id: 'p4', name: 'Player 4', avatar: 'detective', color: PLAYER_COLORS[3] },
  ]);

  const updatePlayer = (index: number, patch: Partial<PlayerConfig>) => {
    setConfigs((prev) =>
      prev.map((p, i) => (i === index ? { ...p, ...patch } : p))
    );
  };

  const handleStart = () => {
    soundEngine.playGhostLaugh();
    const activePlayers = configs.slice(0, playerCount).map((p, i) => ({
      ...p,
      name: p.name.trim() || DEFAULT_NAMES[i],
    }));
    onStartGame(activePlayers, mode, viewMode);
  };

  return (
    <div className="setup-screen">
      <div className="setup-card">
        <div className="setup-header">
          <div className="ghost-badge">
            <Ghost size={40} />
          </div>
          <h1 className="spooky-title">GHOST CASTLE 3D</h1>
          <p className="setup-subtitle">
            Race up the haunted tower, dodge the glowing skull, and slam the ghost&apos;s coffin shut!
          </p>
        </div>

        {/* Step 1: How many players? */}
        <section className="setup-section">
          <label className="section-label">
            <Users size={18} />
            How many explorers are playing?
          </label>
          <div className="count-selector">
            {[2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                className={`count-btn ${playerCount === count ? 'active' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  setPlayerCount(count);
                }}
              >
                <span className="count-num">{count}</span>
                <span className="count-text">Players</span>
              </button>
            ))}
          </div>
        </section>

        {/* Step 2: Customize Players */}
        <section className="setup-section">
          <label className="section-label">Choose your Explorers</label>
          <div className="players-grid">
            {configs.slice(0, playerCount).map((player, idx) => (
              <div
                key={player.id}
                className="player-setup-tile"
                style={{ borderColor: player.color }}
              >
                <div className="player-row-top">
                  <span
                    className="player-num-dot"
                    style={{ backgroundColor: player.color }}
                  >
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    className="player-name-input"
                    value={player.name}
                    maxLength={14}
                    placeholder={DEFAULT_NAMES[idx]}
                    onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                  />
                </div>

                <div className="avatar-row">
                  {AVATAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      className={`avatar-chip ${player.avatar === opt.id ? 'selected' : ''}`}
                      onClick={() => {
                        soundEngine.playClick();
                        updatePlayer(idx, { avatar: opt.id as CharacterAvatar });
                      }}
                    >
                      <span>{opt.emoji}</span>
                    </button>
                  ))}
                </div>

                <div className="color-row">
                  {PLAYER_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      aria-label={`Select color ${col}`}
                      className={`color-dot ${player.color === col ? 'selected' : ''}`}
                      style={{ backgroundColor: col }}
                      onClick={() => {
                        soundEngine.playClick();
                        updatePlayer(idx, { color: col });
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Step 3: Game Mode */}
        <section className="setup-section">
          <label className="section-label">
            <Sparkles size={18} />
            Game Mode
          </label>
          <div className="mode-selector">
            <button
              type="button"
              className={`mode-btn ${mode === 'magic' ? 'active' : ''}`}
              onClick={() => {
                soundEngine.playClick();
                setMode('magic');
              }}
            >
              <strong>✨ Magic Items Mode</strong>
              <span>Ghost Shields, Turbo Boots, Skeleton Keys &amp; Boo Whistles!</span>
            </button>
            <button
              type="button"
              className={`mode-btn ${mode === 'classic' ? 'active' : ''}`}
              onClick={() => {
                soundEngine.playClick();
                setMode('classic');
              }}
            >
              <strong>🎲 Classic 1985 Rules</strong>
              <span>Pure simple board game fun — roll, dodge traps, and race to the top!</span>
            </button>
          </div>
        </section>

        {/* Step 4: Board View Style */}
        <section className="setup-section">
          <label className="section-label">
            <Box size={18} />
            Board View (you can switch anytime!)
          </label>
          <div className="mode-selector">
            <button
              type="button"
              className={`mode-btn ${viewMode === '3d' ? 'active' : ''}`}
              onClick={() => {
                soundEngine.playClick();
                setViewMode('3d');
              }}
            >
              <strong>🏰 3D Interactive Castle</strong>
              <span>Rotatable 3D miniature board with glowing skull &amp; traps</span>
            </button>
            <button
              type="button"
              className={`mode-btn ${viewMode === '2d' ? 'active' : ''}`}
              onClick={() => {
                soundEngine.playClick();
                setViewMode('2d');
              }}
            >
              <strong>🗺️ 2D Illustrated Board</strong>
              <span>Crisp top-down tabletop view — great on phones &amp; tablets!</span>
            </button>
          </div>
        </section>

        <button type="button" className="start-game-btn" onClick={handleStart}>
          <Play size={22} fill="currentColor" />
          Enter the Ghost Castle!
        </button>

        {onBackToLobby && (
          <button type="button" className="secondary-btn" onClick={onBackToLobby}>
            ← Back to Online Lobby
          </button>
        )}
      </div>
    </div>
  );
};
