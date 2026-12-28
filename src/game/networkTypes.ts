import {
  CharacterAvatar,
  DiceRollResult,
  GameMode,
  GameState,
  MagicItemType,
  PlayerConfig,
  RoomId,
} from './types.js';

export const TURN_DURATION_SECONDS = 30;

export interface RoomMember extends PlayerConfig {
  connected: boolean;
  isHost: boolean;
}

export interface SessionSummary {
  roomId: string;
  name: string;
  hostName: string;
  mode: GameMode;
  status: 'lobby' | 'playing' | 'finished';
  playerCount: number;
  maxPlayers: number;
}

export interface RoomSnapshot {
  roomId: string;
  name: string;
  hostPlayerId: string;
  mode: GameMode;
  status: 'lobby' | 'playing' | 'finished';
  members: RoomMember[];
  gameState: GameState | null;
  turnSecondsLeft: number | null;
}

export type ServerAnimEvent =
  | {
      type: 'dice_rolling';
      playerId: string;
      boostBonus: number;
      autoRolled?: boolean;
    }
  | {
      type: 'dice_landed';
      playerId: string;
      result: DiceRollResult;
      boostBonus: number;
    }
  | {
      type: 'pawn_move';
      playerId: string;
      fromTile: number;
      toTile: number;
      spooked?: boolean;
    }
  | {
      type: 'callout';
      emoji: string;
      title: string;
      subtitle: string;
      tone: 'spooky' | 'magic' | 'info';
      durationMs: number;
    }
  | {
      type: 'skull_drop';
      room: RoomId;
    }
  | {
      type: 'trap_cutscene';
      room: RoomId;
      victimIds: string[];
    }
  | {
      type: 'sound';
      cue:
        | 'ghost_laugh'
        | 'skull_rattle'
        | 'shield_block'
        | 'spooked'
        | 'magic_item'
        | 'victory';
    };

export interface CreateRoomPayload {
  roomName: string;
  mode: GameMode;
  playerName: string;
  avatar: CharacterAvatar;
  color: string;
}

export interface JoinRoomPayload {
  roomId: string;
  playerName: string;
  avatar: CharacterAvatar;
  color: string;
}

export interface UpdateProfilePayload {
  playerId?: string;
  playerName: string;
  avatar: CharacterAvatar;
  color: string;
}

export interface AddLocalPlayerPayload {
  playerName: string;
  avatar: CharacterAvatar;
  color: string;
}
