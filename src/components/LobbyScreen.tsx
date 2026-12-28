import React, { useState } from 'react';
import {
  Ghost,
  Globe,
  Play,
  Plus,
  RefreshCw,
  Users,
  Wifi,
  WifiOff,
  LogOut,
  Crown,
  UserPlus,
  X,
} from 'lucide-react';
import { AVATAR_OPTIONS, PLAYER_COLORS } from '../game/boardData';
import {
  AddLocalPlayerPayload,
  CreateRoomPayload,
  JoinRoomPayload,
  RoomSnapshot,
  SessionSummary,
  UpdateProfilePayload,
} from '../game/networkTypes';
import { CharacterAvatar, GameMode } from '../game/types';
import { soundEngine } from '../game/soundEngine';
import { BoardViewMode } from './SetupScreen';
import { InstallPWABanner } from './InstallPWABanner';

interface LobbyScreenProps {
  connected: boolean;
  sessions: SessionSummary[];
  activeRoom: RoomSnapshot | null;
  myPlayerIds: string[];
  errorText: string | null;
  preferredView: BoardViewMode;
  onChangePreferredView: (v: BoardViewMode) => void;
  onRefreshSessions: () => void;
  onCreateRoom: (payload: CreateRoomPayload) => void;
  onJoinRoom: (payload: JoinRoomPayload) => void;
  onUpdateProfile: (payload: UpdateProfilePayload) => void;
  onAddLocalPlayer: (payload: AddLocalPlayerPayload) => void;
  onRemoveLocalPlayer: (playerId: string) => void;
  onStartOnlineGame: () => void;
  onLeaveRoom: () => void;
  onOpenLocalSetup: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  connected,
  sessions,
  activeRoom,
  myPlayerIds,
  errorText,
  preferredView,
  onChangePreferredView,
  onRefreshSessions,
  onCreateRoom,
  onJoinRoom,
  onUpdateProfile,
  onAddLocalPlayer,
  onRemoveLocalPlayer,
  onStartOnlineGame,
  onLeaveRoom,
  onOpenLocalSetup,
}) => {
  const [playerName, setPlayerName] = useState('Explorer');
  const [avatar, setAvatar] = useState<CharacterAvatar>('explorer');
  const [color, setColor] = useState(PLAYER_COLORS[0]);
  const [roomName, setRoomName] = useState('Family Ghost Castle');
  const [mode, setMode] = useState<GameMode>('magic');
  const [joinCode, setJoinCode] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const getAvatarEmoji = (a: string) =>
    AVATAR_OPTIONS.find((opt) => opt.id === a)?.emoji ?? '🔦';

  // === WAITING ROOM VIEW (once inside a room before game starts) ===
  if (activeRoom && activeRoom.status === 'lobby') {
    const isHost = myPlayerIds.includes(activeRoom.hostPlayerId);
    const canStart = isHost && activeRoom.members.length >= 2;
    const myMembers = activeRoom.members.filter((m) => myPlayerIds.includes(m.id));
    const canAddMore = activeRoom.members.length < 4;

    const handleAddLocal = () => {
      soundEngine.playClick();
      const nextNum = activeRoom.members.length + 1;
      const nextAvatar = AVATAR_OPTIONS[(nextNum - 1) % AVATAR_OPTIONS.length];
      const nextColor = PLAYER_COLORS[(nextNum - 1) % PLAYER_COLORS.length];
      onAddLocalPlayer({
        playerName: `Player ${nextNum}`,
        avatar: nextAvatar.id,
        color: nextColor,
      });
    };

    return (
      <div className="setup-screen">
        <div className="setup-card">
          <div className="waiting-header">
            <div>
              <div className="room-code-pill">Room Code: {activeRoom.roomId}</div>
              <h2 className="spooky-title waiting-title">{activeRoom.name}</h2>
              <p className="setup-subtitle">
                {activeRoom.mode === 'magic' ? '✨ Magic Items Mode' : '🎲 Classic 1985 Rules'} •
                Explorers ({activeRoom.members.length}/4)
              </p>
            </div>
            <button type="button" className="icon-btn" onClick={onLeaveRoom} title="Leave Room">
              <LogOut size={18} />
            </button>
          </div>

          {errorText && <div className="lobby-error">{errorText}</div>}

          <section className="setup-section">
            <div className="section-label-row">
              <label className="section-label">
                <Users size={18} />
                Explorers in this Castle
              </label>
              {canAddMore && (
                <button
                  type="button"
                  className="small-action-btn primary"
                  onClick={handleAddLocal}
                >
                  <UserPlus size={15} /> Add Local Player (This Screen)
                </button>
              )}
            </div>
            <div className="waiting-members-list">
              {activeRoom.members.map((m) => {
                const isMine = myPlayerIds.includes(m.id);
                const isExtraLocal = isMine && myPlayerIds[0] !== m.id;
                return (
                  <div
                    key={m.id}
                    className="waiting-member-card"
                    style={{ borderColor: m.color }}
                  >
                    <span className="turn-avatar-circle" style={{ backgroundColor: m.color }}>
                      {getAvatarEmoji(m.avatar)}
                    </span>
                    <div className="member-meta">
                      <strong>
                        {m.name} {isMine ? '(This Device)' : ''}
                      </strong>
                      <span>
                        {m.isHost ? (
                          <span className="host-tag">
                            <Crown size={12} /> Host
                          </span>
                        ) : isMine ? (
                          'Sharing this screen'
                        ) : (
                          'Joined from another device'
                        )}
                      </span>
                    </div>
                    {isExtraLocal && (
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ marginLeft: 'auto', width: 30, height: 30 }}
                        title="Remove local player"
                        onClick={() => {
                          soundEngine.playClick();
                          onRemoveLocalPlayer(m.id);
                        }}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Customize all explorers controlled by this device */}
          <section className="setup-section">
            <label className="section-label">
              Customize {myMembers.length > 1 ? 'Your Local Explorers' : 'Your Explorer'}
            </label>
            <div className="players-grid">
              {myMembers.map((member) => (
                <div
                  key={member.id}
                  className="player-setup-tile"
                  style={{ borderColor: member.color }}
                >
                  <input
                    type="text"
                    className="player-name-input"
                    value={member.name}
                    maxLength={14}
                    placeholder="Explorer Name"
                    onChange={(e) =>
                      onUpdateProfile({
                        playerId: member.id,
                        playerName: e.target.value,
                        avatar: member.avatar,
                        color: member.color,
                      })
                    }
                  />
                  <div className="avatar-row">
                    {AVATAR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`avatar-chip ${member.avatar === opt.id ? 'selected' : ''}`}
                        onClick={() => {
                          soundEngine.playClick();
                          onUpdateProfile({
                            playerId: member.id,
                            playerName: member.name,
                            avatar: opt.id,
                            color: member.color,
                          });
                        }}
                      >
                        {opt.emoji}
                      </button>
                    ))}
                  </div>
                  <div className="color-row">
                    {PLAYER_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        className={`color-dot ${member.color === col ? 'selected' : ''}`}
                        style={{ backgroundColor: col }}
                        onClick={() => {
                          soundEngine.playClick();
                          onUpdateProfile({
                            playerId: member.id,
                            playerName: member.name,
                            avatar: member.avatar,
                            color: col,
                          });
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="view-pref-row">
            <span>Your Board View:</span>
            <div className="view-pref-pills">
              <button
                type="button"
                className={`pill-choice ${preferredView === '3d' ? 'active' : ''}`}
                onClick={() => onChangePreferredView('3d')}
              >
                🏰 3D
              </button>
              <button
                type="button"
                className={`pill-choice ${preferredView === '2d' ? 'active' : ''}`}
                onClick={() => onChangePreferredView('2d')}
              >
                🗺️ 2D
              </button>
            </div>
          </div>

          {isHost ? (
            <button
              type="button"
              className="start-game-btn"
              disabled={!canStart}
              onClick={() => {
                soundEngine.playGhostLaugh();
                onStartOnlineGame();
              }}
            >
              <Play size={20} fill="currentColor" />
              {canStart
                ? 'Start Haunted Adventure!'
                : 'Add a local player or wait for someone to join...'}
            </button>
          ) : (
            <div className="waiting-host-note">
              ⏳ Waiting for the Host to start the game...
            </div>
          )}
        </div>
      </div>
    );
  }

  // === MAIN LOBBY / ACTIVE SESSIONS SCREEN ===
  const openSessions = sessions.filter((s) => s.status === 'lobby' && s.playerCount < s.maxPlayers);

  return (
    <div className="setup-screen">
      <div className="setup-card">
        <div className="setup-header">
          <div className="ghost-badge">
            <Ghost size={40} />
          </div>
          <h1 className="spooky-title">GHOST CASTLE 3D</h1>
          <p className="setup-subtitle">
            Play together on phones &amp; tablets over Wi-Fi, or pass-and-play on one screen!
          </p>
          <div className={`server-status-pill ${connected ? 'online' : 'offline'}`}>
            {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
            {connected
              ? 'Server Connected — Multi-Device Ready'
              : 'Offline Mode — Pass-and-Play Available'}
          </div>
        </div>

        <InstallPWABanner />

        {/* Crystal-clear Top Mode Switcher: Same Screen vs Multi-Device */}
        <div className="play-mode-banner">
          <button
            type="button"
            className="play-mode-card local"
            onClick={() => {
              soundEngine.playClick();
              onOpenLocalSetup();
            }}
          >
            <span className="play-mode-emoji">🛋️</span>
            <div>
              <strong>Same Screen (Pass &amp; Play)</strong>
              <span>2–4 players sharing this device or TV</span>
            </div>
          </button>
          <div className="play-mode-card online active">
            <span className="play-mode-emoji">🌐</span>
            <div>
              <strong>Multi-Device (Wi-Fi Lobby)</strong>
              <span>Join from phones &amp; tablets below</span>
            </div>
          </div>
        </div>

        {errorText && <div className="lobby-error">{errorText}</div>}

        {/* Quick Explorer Profile for joining/creating online */}
        <section className="setup-section">
          <label className="section-label">Your Explorer Profile</label>
          <div className="quick-profile-bar">
            <input
              type="text"
              className="player-name-input"
              value={playerName}
              maxLength={14}
              placeholder="Your Name"
              onChange={(e) => setPlayerName(e.target.value)}
            />
            <div className="avatar-row compact">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.label}
                  className={`avatar-chip ${avatar === opt.id ? 'selected' : ''}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setAvatar(opt.id);
                    setColor(opt.defaultColor);
                  }}
                >
                  {opt.emoji}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Active Online Sessions List */}
        <section className="setup-section">
          <div className="section-label-row">
            <label className="section-label">
              <Globe size={18} />
              Active Castle Sessions ({openSessions.length})
            </label>
            <div className="lobby-inline-actions">
              <button
                type="button"
                className="small-action-btn"
                onClick={() => {
                  soundEngine.playClick();
                  onRefreshSessions();
                }}
                disabled={!connected}
              >
                <RefreshCw size={14} /> Refresh
              </button>
              <button
                type="button"
                className="small-action-btn primary"
                onClick={() => {
                  soundEngine.playClick();
                  setShowCreateForm((v) => !v);
                }}
                disabled={!connected}
              >
                <Plus size={15} /> Create Castle
              </button>
            </div>
          </div>

          {showCreateForm && connected && (
            <div className="create-room-box">
              <input
                type="text"
                className="player-name-input"
                value={roomName}
                maxLength={28}
                placeholder="Castle Name (e.g. Family Game Night)"
                onChange={(e) => setRoomName(e.target.value)}
              />
              <div className="mode-selector">
                <button
                  type="button"
                  className={`mode-btn ${mode === 'magic' ? 'active' : ''}`}
                  onClick={() => setMode('magic')}
                >
                  <strong>✨ Magic Items</strong>
                  <span>Shields, Boots, Keys &amp; Whistles</span>
                </button>
                <button
                  type="button"
                  className={`mode-btn ${mode === 'classic' ? 'active' : ''}`}
                  onClick={() => setMode('classic')}
                >
                  <strong>🎲 Classic 1985</strong>
                  <span>Pure simple board rules</span>
                </button>
              </div>
              <button
                type="button"
                className="start-game-btn"
                onClick={() => {
                  soundEngine.playClick();
                  onCreateRoom({ roomName, mode, playerName, avatar, color });
                }}
              >
                <Plus size={18} /> Open Castle Room
              </button>
            </div>
          )}

          {openSessions.length === 0 ? (
            <div className="empty-sessions-box">
              {connected
                ? 'No open castles yet! Tap "Create Castle" to host one for your family.'
                : 'Server not detected — start the server or use Pass-and-Play below!'}
            </div>
          ) : (
            <div className="sessions-list">
              {openSessions.map((s) => (
                <div key={s.roomId} className="session-card">
                  <div className="session-info">
                    <strong>{s.name}</strong>
                    <span>
                      Host: {s.hostName} • {s.mode === 'magic' ? '✨ Magic' : '🎲 Classic'} •{' '}
                      {s.playerCount}/{s.maxPlayers} players
                    </span>
                  </div>
                  <button
                    type="button"
                    className="join-session-btn"
                    onClick={() => {
                      soundEngine.playClick();
                      onJoinRoom({ roomId: s.roomId, playerName, avatar, color });
                    }}
                  >
                    Join ({s.roomId})
                  </button>
                </div>
              ))}
            </div>
          )}

          {connected && (
            <div className="join-code-row">
              <input
                type="text"
                className="player-name-input"
                value={joinCode}
                maxLength={6}
                placeholder="Or enter 4-letter room code..."
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              />
              <button
                type="button"
                className="join-session-btn"
                disabled={joinCode.trim().length < 4}
                onClick={() => {
                  soundEngine.playClick();
                  onJoinRoom({ roomId: joinCode, playerName, avatar, color });
                }}
              >
                Join Code
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
