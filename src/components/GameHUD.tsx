import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  HelpCircle,
  RotateCcw,
  Volume2,
  VolumeX,
  Music,
  Maximize2,
  Minimize2,
  Dices,
  Crosshair,
  X,
} from 'lucide-react';
import { AVATAR_OPTIONS, FINISH_TILE_INDEX, MAGIC_ITEMS } from '../game/boardData';
import { BoardTheme, GameState, MagicItemType } from '../game/types';
import { CameraPreset } from '../scene/GhostCastleScene';
import { BoardViewMode } from './SetupScreen';

interface GameHUDProps {
  gameState: GameState;
  viewMode: BoardViewMode;
  boardTheme: BoardTheme;
  muted: boolean;
  ambienceOn: boolean;
  isOnline?: boolean;
  isMyTurn?: boolean;
  roomCode?: string | null;
  turnSecondsLeft?: number | null;
  onToggleViewMode: () => void;
  onToggleBoardTheme: () => void;
  onToggleMute: () => void;
  onToggleAmbience: () => void;
  onRollDice: () => void;
  onUseItem: (item: MagicItemType) => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onFocusCurrentPlayer: () => void;
  onRestartSetup: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  gameState,
  viewMode,
  boardTheme,
  muted,
  ambienceOn,
  isOnline = false,
  isMyTurn = true,
  roomCode = null,
  turnSecondsLeft = null,
  onToggleViewMode,
  onToggleBoardTheme,
  onToggleMute,
  onToggleAmbience,
  onRollDice,
  onUseItem,
  onCameraPreset,
  onFocusCurrentPlayer,
  onRestartSetup,
}) => {
  const rulesDialogRef = useRef<HTMLDialogElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);

  useEffect(() => {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    setCanFullscreen(
      Boolean(docEl.requestFullscreen || docEl.webkitRequestFullscreen)
    );

    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const handleToggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        if (docEl.requestFullscreen) await docEl.requestFullscreen();
        else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
      }
    } catch {
      // Ignore if user/browser disallows fullscreen
    }
  };

  const currentPlayer = gameState.players[gameState.currentPlayerIndex];
  const canAct = gameState.phase === 'waiting_roll' && (!isOnline || isMyTurn);

  const getAvatarEmoji = (avatarId: string) =>
    AVATAR_OPTIONS.find((a) => a.id === avatarId)?.emoji ?? '🔦';

  const openRules = () => {
    rulesDialogRef.current?.showModal();
  };

  const closeRules = () => {
    rulesDialogRef.current?.close();
  };

  return (
    <>
      <div className="hud-layer">
        {/* Top Bar: Players + Utility Controls */}
        <div className="hud-top">
          <div className="player-cards-strip">
            {gameState.players.map((p, idx) => {
              const isCurrent = idx === gameState.currentPlayerIndex;
              const pct = Math.round((p.tileIndex / FINISH_TILE_INDEX) * 100);
              const hasShield = p.items.includes('shield');
              return (
                <div
                  key={p.id}
                  className={`hud-player-card ${isCurrent ? 'current' : ''}`}
                  style={{
                    borderColor: isCurrent ? p.color : 'rgba(255,255,255,0.14)',
                    boxShadow: isCurrent ? `0 0 18px ${p.color}66` : undefined,
                  }}
                >
                  <div className="hud-player-top">
                    <span className="hud-avatar">{getAvatarEmoji(p.avatar)}</span>
                    <span className="hud-name">{p.name}</span>
                    {hasShield && (
                      <span className="shield-pill" title="Protected by Ghost Shield!">
                        🛡️
                      </span>
                    )}
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.max(6, pct)}%`, backgroundColor: p.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hud-utilities">
            {roomCode && (
              <span className="hud-room-badge" title="Online Room Code">
                🏰 {roomCode}
              </span>
            )}
            <button
              type="button"
              className="view-toggle-btn"
              title={`Switch to ${viewMode === '3d' ? '2D Illustrated' : '3D Castle'} View`}
              onClick={onToggleViewMode}
            >
              {viewMode === '3d' ? '2D' : '3D'}
            </button>
            <button
              type="button"
              className={`theme-toggle-btn ${boardTheme === 'scary' ? 'is-scary' : ''}`}
              title="Switch Board Style: Modern → 1985 Classic → Scary Realistic"
              onClick={onToggleBoardTheme}
            >
              {boardTheme === 'scary'
                ? '🩸 Scary'
                : boardTheme === 'classic1985'
                  ? '1985'
                  : 'Modern'}
            </button>
            {viewMode === '3d' && (
              <>
                <button
                  type="button"
                  className="icon-btn"
                  title="Focus on Current Explorer"
                  onClick={onFocusCurrentPlayer}
                >
                  <Crosshair size={18} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Reset 3D Castle View"
                  onClick={() => onCameraPreset('overview')}
                >
                  <Camera size={18} />
                </button>
              </>
            )}
            {canFullscreen && (
              <button
                type="button"
                className="icon-btn"
                title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                onClick={handleToggleFullscreen}
              >
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
            )}
            <button
              type="button"
              className={`icon-btn ${ambienceOn && !muted ? 'active-music' : ''}`}
              title={ambienceOn ? 'Turn Off Haunted Music Box' : 'Play Haunted Music Box'}
              onClick={onToggleAmbience}
            >
              <Music size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={muted ? 'Unmute Spooky Sounds' : 'Mute Sounds'}
              onClick={onToggleMute}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              title="How to Play"
              onClick={openRules}
            >
              <HelpCircle size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Back to Setup"
              onClick={onRestartSetup}
            >
              <RotateCcw size={18} />
            </button>
          </div>
        </div>

        {/* Center-Top Floating Story / Event Banner */}
        <div className={`event-banner tone-${gameState.bannerTone}`}>
          {gameState.bannerText}
        </div>

        {/* Bottom Interactive Action Dock */}
        <div className="hud-bottom">
          <div className="turn-dock">
            <div className="turn-who">
              <span
                className="turn-avatar-circle"
                style={{ backgroundColor: currentPlayer.color }}
              >
                {getAvatarEmoji(currentPlayer.avatar)}
              </span>
              <div>
                <div className="turn-label">
                  {isOnline && isMyTurn ? 'YOUR TURN!' : 'Current Turn'}
                  {turnSecondsLeft !== null && gameState.phase === 'waiting_roll' && (
                    <span
                      className={`turn-timer-pill ${turnSecondsLeft <= 10 ? 'urgent' : ''}`}
                    >
                      ⏰ {turnSecondsLeft}s
                    </span>
                  )}
                </div>
                <div className="turn-player-name">
                  {currentPlayer.name}
                  {currentPlayer.activeBoost > 0 && (
                    <span className="boost-badge">⚡ +{currentPlayer.activeBoost}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Magic Items Belt (if in Magic mode) */}
            {gameState.mode === 'magic' && (
              <div className="items-belt">
                {currentPlayer.items.length === 0 ? (
                  <span className="no-items-hint">Land on gold chests for magic items!</span>
                ) : (
                  currentPlayer.items.map((itemId, idx) => {
                    const info = MAGIC_ITEMS[itemId];
                    const isActiveUsable = info.timing === 'active' && canAct;
                    return (
                      <button
                        key={`${itemId}-${idx}`}
                        type="button"
                        className={`item-btn ${info.timing === 'passive' ? 'passive' : ''}`}
                        disabled={!isActiveUsable}
                        title={`${info.name}: ${info.description}`}
                        onClick={() => onUseItem(itemId)}
                      >
                        <span className="item-emoji">{info.emoji}</span>
                        <span className="item-name">{info.name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Big Tactile Roll Button */}
            <button
              type="button"
              className={`roll-btn ${gameState.phase === 'rolling' ? 'shaking' : ''}`}
              disabled={!canAct}
              onClick={onRollDice}
              style={{
                background: canAct
                  ? `linear-gradient(135deg, ${currentPlayer.color}, #7c3aed)`
                  : undefined,
              }}
            >
              <Dices size={26} />
              <span>
                {gameState.phase === 'rolling'
                  ? 'Rolling...'
                  : gameState.phase === 'skull_dropping'
                    ? 'SKULL FALLING!'
                    : gameState.phase === 'moving'
                      ? 'Moving...'
                      : isOnline && !isMyTurn
                        ? `Waiting for ${currentPlayer.name}...`
                        : 'ROLL DIE!'}
              </span>
              {gameState.lastRoll && gameState.phase !== 'waiting_roll' && (
                <span className="last-roll-pill">
                  {gameState.lastRoll.kind === 'ghost' ? '👻' : gameState.lastRoll.value}
                </span>
              )}
            </button>
          </div>
          {viewMode === '3d' && (
            <div className="camera-hint">
              Drag to rotate the 3D castle • Scroll or pinch to zoom
            </div>
          )}
        </div>
      </div>

      {/* Native Accessible Rules Dialog */}
      <dialog
        ref={rulesDialogRef}
        className="rules-dialog"
        onClick={(e) => {
          if (e.target === rulesDialogRef.current) closeRules();
        }}
      >
        <div className="rules-content">
          <div className="rules-header">
            <h2>👻 How to Play Ghost Castle</h2>
            <button type="button" className="icon-btn" onClick={closeRules} aria-label="Close rules">
              <X size={20} />
            </button>
          </div>
          <ul className="rules-list">
            <li>
              <strong>🏆 Win the Game:</strong> Be the first explorer to climb the Grand Staircase and reach the <strong>Ghost&apos;s Coffin</strong> at the top!
            </li>
            <li>
              <strong>🔵 Blue Safe Tiles vs 🔴 Red Danger Tiles:</strong> You are always safe from traps on Blue tiles. Standing on Red tiles puts you in danger!
            </li>
            <li>
              <strong>💀 The Glowing Skull:</strong> Roll the <strong>Ghost Face</strong> on the die (or land on a green <strong>Ghost Trap</strong> tile) to drop the glowing skull down the central tower!
            </li>
            <li>
              <strong>⚡ 4 Haunted Traps:</strong> The skull randomly shoots into the <em>Library Bookcase</em>, <em>Falling Axe Hall</em>, <em>Haunted Portrait Gallery</em>, or <em>Grand Staircase</em>. Anyone on a Red tile in that room gets spooked back to the nearest Blue Safe tile!
            </li>
            <li>
              <strong>✨ Magic Items (Gold Chests):</strong>
              <ul>
                <li>🛡️ <strong>Ghost Shield:</strong> Automatically blocks 1 trap!</li>
                <li>⚡ <strong>Turbo Boots:</strong> Use before rolling for +2 bonus steps!</li>
                <li>🔑 <strong>Skeleton Key:</strong> Zip forward 4 spaces through a secret passage!</li>
                <li>👻 <strong>Boo Whistle:</strong> Drop the Glowing Skull on your friends right now!</li>
              </ul>
            </li>
          </ul>
          <button type="button" className="start-game-btn" onClick={closeRules}>
            Got it — Let&apos;s Play!
          </button>
        </div>
      </dialog>
    </>
  );
};
