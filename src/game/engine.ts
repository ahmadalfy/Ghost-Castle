import { BOARD_TILES, FINISH_TILE_INDEX } from './boardData.js';
import {
  DiceRollResult,
  GameMode,
  GameState,
  MagicItemType,
  PlayerConfig,
  PlayerState,
  RoomId,
  TrapResult,
} from './types.js';

const ALL_ROOMS: RoomId[] = ['library', 'hall', 'gallery', 'stairs'];
const ALL_ITEMS: MagicItemType[] = ['shield', 'boost', 'key', 'whistle'];

export function createInitialGameState(
  configs: PlayerConfig[],
  mode: GameMode
): GameState {
  const players: PlayerState[] = configs.map((cfg) => ({
    ...cfg,
    tileIndex: 0,
    items: mode === 'magic' ? ['shield'] : [], // Everyone starts with 1 Ghost Shield in Magic mode for instant fun!
    timesSpooked: 0,
    itemsUsed: 0,
    activeBoost: 0,
  }));

  return {
    phase: 'waiting_roll',
    mode,
    players,
    currentPlayerIndex: 0,
    lastRoll: null,
    lastTrapRoom: null,
    winnerId: null,
    bannerText: `${players[0].name}'s turn! Roll the Haunted Die!`,
    bannerTone: 'info',
  };
}

/**
 * 6-sided Haunted Die:
 * Faces 1-5 move that many spaces; Face 6 is the GHOST SKULL!
 */
export function rollHauntedDie(): DiceRollResult {
  const face = Math.floor(Math.random() * 6) + 1;
  if (face === 6) {
    return { kind: 'ghost', value: 0 };
  }
  return { kind: 'number', value: face };
}

/**
 * Picks a random haunted room for the Whammy Skull to shoot into.
 * Slightly favors rooms that actually have players on danger spaces for excitement,
 * while remaining genuinely unpredictable!
 */
export function pickSkullTrapRoom(players: PlayerState[]): RoomId {
  const occupiedDangerRooms = ALL_ROOMS.filter((room) =>
    players.some((p) => {
      const tile = BOARD_TILES[p.tileIndex];
      return tile && tile.room === room && (tile.type === 'danger' || tile.type === 'ghost');
    })
  );

  // 55% chance to pick from an occupied room if any exists, otherwise pure random
  if (occupiedDangerRooms.length > 0 && Math.random() < 0.55) {
    return occupiedDangerRooms[Math.floor(Math.random() * occupiedDangerRooms.length)];
  }
  return ALL_ROOMS[Math.floor(Math.random() * ALL_ROOMS.length)];
}

/**
 * Finds the nearest safe (or start) tile strictly behind `fromTileIndex`.
 */
export function findNearestSafeTileBehind(fromTileIndex: number): number {
  for (let i = fromTileIndex - 1; i >= 0; i--) {
    const t = BOARD_TILES[i];
    if (t.type === 'safe' || t.type === 'start') {
      return i;
    }
  }
  return 0;
}

/**
 * Evaluates who gets spooked when the Glowing Skull hits `room`.
 * Players on `danger` or `ghost` tiles in that room are caught —
 * unless they hold a Ghost Shield!
 */
export function evaluateTrapRoom(players: PlayerState[], room: RoomId): TrapResult {
  const spookedPlayers: TrapResult['spookedPlayers'] = [];
  const shieldedPlayerIds: string[] = [];

  for (const player of players) {
    const tile = BOARD_TILES[player.tileIndex];
    if (!tile) continue;
    if (tile.room === room && (tile.type === 'danger' || tile.type === 'ghost')) {
      if (player.items.includes('shield')) {
        shieldedPlayerIds.push(player.id);
      } else {
        const safeTile = findNearestSafeTileBehind(player.tileIndex);
        spookedPlayers.push({
          playerId: player.id,
          fromTile: player.tileIndex,
          toTile: safeTile,
        });
      }
    }
  }

  return { room, spookedPlayers, shieldedPlayerIds };
}

export function pickRandomMagicItem(existingItems: MagicItemType[]): MagicItemType {
  // Avoid giving duplicate shield if they already have one
  const candidates = ALL_ITEMS.filter(
    (item) => !(item === 'shield' && existingItems.includes('shield'))
  );
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function clampTileIndex(index: number): number {
  return Math.max(0, Math.min(FINISH_TILE_INDEX, index));
}
