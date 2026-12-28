import React from 'react';
import { AVATAR_OPTIONS, BOARD_TILES, ROOM_METADATA } from '../game/boardData';
import { BoardTheme, GameState, PlayerState, RoomId } from '../game/types';

interface Board2DProps {
  gameState: GameState;
  theme?: BoardTheme;
}

/**
 * Maps 3D castle coordinates (-8..+8) cleanly onto the 1000x1000 SVG canvas (90..910).
 */
function toSvgCoord(val: number): number {
  return 500 + val * 51;
}

function getTileColors(type: string, mode: GameState['mode']) {
  const effective = type === 'chest' && mode === 'classic' ? 'safe' : type;
  switch (effective) {
    case 'start':
      return { fill: '#0284c7', stroke: '#7dd3fc', icon: '🚪' };
    case 'safe':
      return { fill: '#1d4ed8', stroke: '#60a5fa', icon: '🛡️' };
    case 'danger':
      return { fill: '#b91c1c', stroke: '#f87171', icon: '⚡' };
    case 'ghost':
      return { fill: '#15803d', stroke: '#4ade80', icon: '💀' };
    case 'chest':
      return { fill: '#b45309', stroke: '#fde047', icon: '✨' };
    case 'finish':
      return { fill: '#ca8a04', stroke: '#fef08a', icon: '🏆' };
    default:
      return { fill: '#334155', stroke: '#94a3b8', icon: '' };
  }
}

function getPawnOffset(tileIndex: number, playerId: string, players: PlayerState[]) {
  const same = players.filter((p) => p.tileIndex === tileIndex);
  if (same.length <= 1) return { dx: 0, dy: 0 };
  const idx = Math.max(0, same.findIndex((p) => p.id === playerId));
  const angle = (idx / same.length) * Math.PI * 2 + Math.PI / 4;
  return {
    dx: Math.cos(angle) * 20,
    dy: Math.sin(angle) * 20,
  };
}

export const Board2D: React.FC<Board2DProps> = ({ gameState, theme = 'simplified' }) => {
  const isClassic = theme === 'classic1985';
  const isScary = theme === 'scary';
  const currentPlayer = gameState.players[gameState.currentPlayerIndex];
  const isSkullDropping =
    gameState.phase === 'skull_dropping' || gameState.phase === 'spooking';
  const activeTrapRoom: RoomId | null = isSkullDropping ? gameState.lastTrapRoom : null;
  const coffinClosed = gameState.phase === 'victory';

  const getAvatarEmoji = (avatar: string) =>
    AVATAR_OPTIONS.find((a) => a.id === avatar)?.emoji ?? '🔦';

  // Build SVG path string connecting all 32 tiles
  const pathPoints = BOARD_TILES.map((t) => `${toSvgCoord(t.x)},${toSvgCoord(t.z)}`).join(' ');

  // Skull shoot destination per room
  const skullRoomTarget: Record<RoomId, { x: number; y: number }> = {
    library: { x: 270, y: 730 },
    hall: { x: 270, y: 270 },
    gallery: { x: 730, y: 270 },
    stairs: { x: 730, y: 730 },
  };

  return (
    <div className={`board-2d-wrapper ${isClassic ? 'theme-1985' : isScary ? 'theme-scary' : ''}`}>
      <svg
        className="board-2d-svg"
        viewBox="0 0 1000 1000"
        role="img"
        aria-label="Ghost Castle 2D Illustrated Board"
      >
        <defs>
          {/* Classic 1985 checkerboard pattern for the Great Hall */}
          <pattern id="checker-1985" width="54" height="54" patternUnits="userSpaceOnUse">
            <rect width="54" height="54" fill="#d6d3d1" />
            <rect width="27" height="27" fill="#292524" />
            <rect x="27" y="27" width="27" height="27" fill="#292524" />
          </pattern>

          {/* Room background gradients (Modern vs 1985 Vintage vs Scary Dark Manor) */}
          <radialGradient id="grad-library" cx="40%" cy="60%" r="70%">
            <stop offset="0%" stopColor={isScary ? '#241812' : isClassic ? '#b45309' : '#59331d'} />
            <stop offset="100%" stopColor={isScary ? '#0a0705' : isClassic ? '#78350f' : '#26140b'} />
          </radialGradient>
          <radialGradient id="grad-hall" cx="40%" cy="40%" r="70%">
            <stop offset="0%" stopColor={isScary ? '#1c1917' : '#422238'} />
            <stop offset="100%" stopColor={isScary ? '#050506' : '#1b0e1c'} />
          </radialGradient>
          <radialGradient id="grad-gallery" cx="60%" cy="40%" r="70%">
            <stop offset="0%" stopColor={isScary ? '#111c1a' : isClassic ? '#14b8a6' : '#134e44'} />
            <stop offset="100%" stopColor={isScary ? '#050808' : isClassic ? '#0f766e' : '#082420'} />
          </radialGradient>
          <radialGradient id="grad-stairs" cx="60%" cy="60%" r="70%">
            <stop offset="0%" stopColor={isScary ? '#2b0d14' : isClassic ? '#b91c1c' : '#4c1d7a'} />
            <stop offset="100%" stopColor={isScary ? '#090305' : isClassic ? '#7f1d1d' : '#1c0b33'} />
          </radialGradient>
          <radialGradient id="grad-tower" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={isScary ? '#94a3b8' : isClassic ? '#bef264' : '#4ade80'} stopOpacity="0.95" />
            <stop offset="50%" stopColor={isScary ? '#334155' : isClassic ? '#22c55e' : '#166534'} stopOpacity="0.9" />
            <stop offset="100%" stopColor={isScary ? '#09090b' : isClassic ? '#14532d' : '#1e1b2e'} stopOpacity="1" />
          </radialGradient>
          <radialGradient id="grad-torch" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#fb923c" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
          </radialGradient>
          <filter id="glow-green" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="drop-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#000" floodOpacity="0.6" />
          </filter>
        </defs>

        {/* Outer Gothic Stone Castle Border */}
        <rect
          x="36"
          y="36"
          width="928"
          height="928"
          rx="42"
          fill={isScary ? '#090a0d' : isClassic ? '#d6c39c' : '#1b152c'}
          stroke={isScary ? '#7f1d1d' : isClassic ? '#92400e' : '#4c3d75'}
          strokeWidth="14"
          filter="url(#drop-shadow)"
        />

        {/* === 4 HAUNTED ROOM QUADRANTS === */}
        {/* North-West: Great Hall */}
        <g className={activeTrapRoom === 'hall' ? 'room-2d-alert' : ''}>
          <rect
            x="64"
            y="64"
            width="430"
            height="430"
            rx="20"
            fill={isClassic ? 'url(#checker-1985)' : 'url(#grad-hall)'}
            stroke={activeTrapRoom === 'hall' ? '#ef4444' : isClassic ? '#78350f' : '#3d2c54'}
            strokeWidth={activeTrapRoom === 'hall' ? '8' : '5'}
          />
          {/* Ectoplasm pit & Giant Axe illustration */}
          <ellipse cx="290" cy="296" rx="88" ry="44" fill="#6b21a8" opacity="0.38" />
          <g
            className={activeTrapRoom === 'hall' ? 'trap-2d-axe-slam' : ''}
            transform="translate(290, 296)"
          >
            <line x1="-82" y1="0" x2="82" y2="0" stroke="#78350f" strokeWidth="10" strokeLinecap="round" />
            <text x="0" y="14" textAnchor="middle" fontSize="54" opacity="0.92">
              🪓
            </text>
          </g>
          <text x="86" y="102" className="room-2d-label" fill="#fca5a5">
            {ROOM_METADATA.hall.emoji} GREAT HALL
          </text>
        </g>

        {/* North-East: Spooky Gallery */}
        <g className={activeTrapRoom === 'gallery' ? 'room-2d-alert' : ''}>
          <rect
            x="506"
            y="64"
            width="430"
            height="430"
            rx="20"
            fill="url(#grad-gallery)"
            stroke={activeTrapRoom === 'gallery' ? '#10b981' : '#254a44'}
            strokeWidth={activeTrapRoom === 'gallery' ? '8' : '4'}
          />
          {/* Ornate Haunted Portrait on north wall */}
          <g
            className={activeTrapRoom === 'gallery' ? 'trap-2d-shake' : ''}
            transform="translate(715, 114)"
          >
            <rect
              x="-52"
              y="-34"
              width="104"
              height="68"
              rx="10"
              fill="#064e3b"
              stroke="#eab308"
              strokeWidth="6"
            />
            <text x="0" y="14" textAnchor="middle" fontSize="40">
              🖼️
            </text>
          </g>
          <text x="914" y="102" textAnchor="end" className="room-2d-label" fill="#6ee7b7">
            SPOOKY GALLERY {ROOM_METADATA.gallery.emoji}
          </text>
        </g>

        {/* South-West: Haunted Library */}
        <g className={activeTrapRoom === 'library' ? 'room-2d-alert' : ''}>
          <rect
            x="64"
            y="506"
            width="430"
            height="430"
            rx="20"
            fill="url(#grad-library)"
            stroke={activeTrapRoom === 'library' ? '#f59e0b' : '#593b25'}
            strokeWidth={activeTrapRoom === 'library' ? '8' : '4'}
          />
          {/* Cozy Library Rug */}
          <rect
            x="200"
            y="665"
            width="170"
            height="120"
            rx="14"
            fill="#7f1d1d"
            stroke="#d97706"
            strokeWidth="5"
            opacity="0.72"
          />
          {/* Secret Bookcase against west wall */}
          <g
            className={activeTrapRoom === 'library' ? 'trap-2d-shake' : ''}
            transform="translate(104, 710)"
          >
            <rect
              x="-24"
              y="-75"
              width="48"
              height="150"
              rx="8"
              fill="#451a03"
              stroke="#d97706"
              strokeWidth="4"
            />
            <text x="0" y="14" textAnchor="middle" fontSize="38">
              📚
            </text>
          </g>
          <text x="86" y="914" className="room-2d-label" fill="#fcd34d">
            {ROOM_METADATA.library.emoji} HAUNTED LIBRARY
          </text>
        </g>

        {/* South-East: Grand Staircase */}
        <g className={activeTrapRoom === 'stairs' ? 'room-2d-alert' : ''}>
          <rect
            x="506"
            y="506"
            width="430"
            height="430"
            rx="20"
            fill="url(#grad-stairs)"
            stroke={activeTrapRoom === 'stairs' ? '#c084fc' : '#4a2b70'}
            strokeWidth={activeTrapRoom === 'stairs' ? '8' : '4'}
          />
          {/* Decorative ascending staircase arcs */}
          <path
            d="M 745 570 Q 845 720 710 820 Q 590 830 610 660"
            fill="none"
            stroke="#7e22ce"
            strokeWidth="46"
            strokeLinecap="round"
            opacity="0.35"
          />
          <text x="914" y="914" textAnchor="end" className="room-2d-label" fill="#e9d5ff">
            GRAND STAIRCASE {ROOM_METADATA.stairs.emoji}
          </text>
        </g>

        {/* 4 Corner Turrets with glowing candle halos */}
        {[
          [54, 54],
          [946, 54],
          [946, 946],
          [54, 946],
        ].map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy} r="58" fill="url(#grad-torch)" />
            <circle
              cx={cx}
              cy={cy}
              r="28"
              fill={isClassic ? '#b91c1c' : '#2e244d'}
              stroke={isClassic ? '#fef08a' : '#7c3aed'}
              strokeWidth="5"
            />
            <circle cx={cx} cy={cy} r="10" fill="#fde047" />
          </g>
        ))}

        {/* Winding Trail Connector */}
        <polyline
          points={pathPoints}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="6"
          strokeDasharray="10 12"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.45"
        />

        {/* === 32 BOARD TILES === */}
        {BOARD_TILES.map((tile) => {
          const cx = toSvgCoord(tile.x);
          const cy = toSvgCoord(tile.z);
          const style = getTileColors(tile.type, gameState.mode);
          const isSpecial = tile.type === 'start' || tile.type === 'finish';
          const r = isSpecial ? 32 : 24;

          return (
            <g key={tile.index} transform={`translate(${cx}, ${cy})`}>
              {tile.type === 'ghost' && (
                <circle r={r + 8} fill="#4ade80" opacity="0.22" className="pulse-2d" />
              )}
              {tile.type === 'finish' && (
                <circle r={r + 10} fill="#facc15" opacity="0.28" className="pulse-2d" />
              )}
              <circle
                r={r}
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth={isSpecial ? 5 : 3.5}
                filter="url(#drop-shadow)"
              />
              <text
                x="0"
                y={isSpecial ? 9 : 7}
                textAnchor="middle"
                fontSize={isSpecial ? '26' : '20'}
              >
                {tile.type === 'finish' ? (coffinClosed ? '⚰️' : '🏆') : style.icon}
              </text>
            </g>
          );
        })}

        {/* === CENTRAL GHOST TOWER / CHIMNEY === */}
        <g
          transform="translate(500, 500)"
          className={isSkullDropping ? 'tower-2d-rattle' : ''}
        >
          <circle r="86" fill="#4ade80" opacity="0.16" />
          <circle
            r="68"
            fill="url(#grad-tower)"
            stroke="#4ade80"
            strokeWidth="6"
            filter="url(#glow-green)"
          />
          <circle r="44" fill="#052e16" stroke="#22c55e" strokeWidth="3" />
          <text x="0" y="16" textAnchor="middle" fontSize="48" className="ghost-2d-bob">
            👻
          </text>
        </g>

        {/* === ANIMATED GLOWING WHAMMY SKULL SHOOTING INTO A ROOM === */}
        {activeTrapRoom && (
          <>
            {/* Glowing laser/ectoplasm trail from Tower Center straight into the hit room */}
            <line
              x1="500"
              y1="500"
              x2={skullRoomTarget[activeTrapRoom].x}
              y2={skullRoomTarget[activeTrapRoom].y}
              stroke="#a3e635"
              strokeWidth="12"
              strokeDasharray="16 12"
              strokeLinecap="round"
              opacity="0.85"
              filter="url(#glow-green)"
            />

            {/* Impact shockwave & clear room hit badge at the exact landing spot */}
            <g
              transform={`translate(${skullRoomTarget[activeTrapRoom].x}, ${skullRoomTarget[activeTrapRoom].y})`}
            >
              <circle
                r="76"
                fill="none"
                stroke="#bef264"
                strokeWidth="8"
                className="shockwave-2d"
              />
              <circle
                r="52"
                fill="#4ade80"
                opacity="0.22"
                filter="url(#glow-green)"
              />
              <g transform="translate(0, 62)">
                <rect
                  x="-96"
                  y="-18"
                  width="192"
                  height="34"
                  rx="17"
                  fill="rgba(5, 46, 22, 0.94)"
                  stroke="#4ade80"
                  strokeWidth="3"
                />
                <text
                  x="0"
                  y="5"
                  textAnchor="middle"
                  fill="#bef264"
                  fontSize="16"
                  fontWeight="700"
                >
                  {ROOM_METADATA[activeTrapRoom].emoji} {ROOM_METADATA[activeTrapRoom].trapName.toUpperCase()}!
                </text>
              </g>
            </g>

            {/* The Glowing Whammy Skull itself flying from (500,500) to the hit room */}
            <g transform="translate(500, 500)">
              <g
                className="skull-2d-shoot"
                style={
                  {
                    '--target-x': `${skullRoomTarget[activeTrapRoom].x - 500}px`,
                    '--target-y': `${skullRoomTarget[activeTrapRoom].y - 500}px`,
                  } as React.CSSProperties
                }
              >
                <circle r="34" fill="#a3e635" opacity="0.45" filter="url(#glow-green)" />
                <text x="0" y="15" textAnchor="middle" fontSize="48">
                  💀
                </text>
              </g>
            </g>
          </>
        )}

        {/* === EXPLORER PAWNS === */}
        {gameState.players.map((player) => {
          const tile = BOARD_TILES[player.tileIndex] ?? BOARD_TILES[0];
          const { dx, dy } = getPawnOffset(player.tileIndex, player.id, gameState.players);
          const px = toSvgCoord(tile.x) + dx;
          const py = toSvgCoord(tile.z) + dy;
          const isCurrent = currentPlayer?.id === player.id;
          const hasShield = player.items.includes('shield');

          return (
            <g
              key={player.id}
              className="pawn-2d-token"
              style={{ transform: `translate(${px}px, ${py}px)` }}
            >
              {isCurrent && (
                <circle
                  r="31"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="5"
                  strokeDasharray="8 6"
                  className="pawn-2d-active-ring"
                />
              )}
              <circle
                r="23"
                fill={player.color}
                stroke="#ffffff"
                strokeWidth="3.5"
                filter="url(#drop-shadow)"
              />
              <text x="0" y="8" textAnchor="middle" fontSize="24">
                {getAvatarEmoji(player.avatar)}
              </text>
              {hasShield && (
                <text x="18" y="-14" textAnchor="middle" fontSize="16">
                  🛡️
                </text>
              )}
              <g transform="translate(0, 34)">
                <rect
                  x="-36"
                  y="-11"
                  width="72"
                  height="19"
                  rx="9"
                  fill="rgba(11, 7, 25, 0.85)"
                  stroke={player.color}
                  strokeWidth="1.5"
                />
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  fill="#fff"
                  fontSize="11"
                  fontWeight="700"
                >
                  {player.name.slice(0, 10)}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
