export type RoomId = 'library' | 'hall' | 'gallery' | 'stairs';

export type TileType = 'start' | 'safe' | 'danger' | 'ghost' | 'chest' | 'finish';

export type CharacterAvatar = 'explorer' | 'wizard' | 'cat' | 'detective';

export type MagicItemType = 'shield' | 'boost' | 'key' | 'whistle';

export interface MagicItemInfo {
  id: MagicItemType;
  name: string;
  emoji: string;
  description: string;
  timing: 'passive' | 'active';
}

export interface BoardTile {
  index: number;
  x: number;
  y: number;
  z: number;
  type: TileType;
  room: RoomId | 'entrance' | 'summit';
  label?: string;
}

export interface PlayerConfig {
  id: string;
  name: string;
  color: string;
  avatar: CharacterAvatar;
}

export interface PlayerState extends PlayerConfig {
  tileIndex: number;
  items: MagicItemType[];
  timesSpooked: number;
  itemsUsed: number;
  activeBoost: number; // +2 if Magic Boost used this turn
}

export type TurnPhase =
  | 'waiting_roll'
  | 'rolling'
  | 'moving'
  | 'skull_dropping'
  | 'spooking'
  | 'victory';

export type GameMode = 'magic' | 'classic';

export type BoardTheme = 'simplified' | 'classic1985' | 'scary';

export interface TrapResult {
  room: RoomId;
  spookedPlayers: {
    playerId: string;
    fromTile: number;
    toTile: number;
  }[];
  shieldedPlayerIds: string[];
}

export interface DiceRollResult {
  kind: 'number' | 'ghost';
  value: number; // 1-5 for number, 0 for ghost face
}

export interface GameState {
  phase: TurnPhase;
  mode: GameMode;
  players: PlayerState[];
  currentPlayerIndex: number;
  lastRoll: DiceRollResult | null;
  lastTrapRoom: RoomId | null;
  winnerId: string | null;
  bannerText: string;
  bannerTone: 'info' | 'spooky' | 'magic' | 'victory';
}
