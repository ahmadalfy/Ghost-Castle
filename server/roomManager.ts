import { Server } from 'socket.io';
import {
  BOARD_TILES,
  FINISH_TILE_INDEX,
  MAGIC_ITEMS,
  ROOM_METADATA,
} from '../src/game/boardData.js';
import {
  clampTileIndex,
  createInitialGameState,
  evaluateTrapRoom,
  pickRandomMagicItem,
  pickSkullTrapRoom,
  rollHauntedDie,
} from '../src/game/engine.js';
import {
  AddLocalPlayerPayload,
  CreateRoomPayload,
  JoinRoomPayload,
  RoomMember,
  RoomSnapshot,
  ServerAnimEvent,
  SessionSummary,
  TURN_DURATION_SECONDS,
  UpdateProfilePayload,
} from '../src/game/networkTypes.js';
import { GameMode, GameState, MagicItemType } from '../src/game/types.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface InternalRoom {
  roomId: string;
  name: string;
  hostPlayerId: string;
  mode: GameMode;
  status: 'lobby' | 'playing' | 'finished';
  members: (RoomMember & { socketId: string | null })[];
  gameState: GameState | null;
  turnSecondsLeft: number | null;
  turnInterval: ReturnType<typeof setInterval> | null;
  isResolvingAction: boolean;
}

function generateRoomCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

export class RoomManager {
  private io: Server;
  private rooms = new Map<string, InternalRoom>();
  private socketToRoom = new Map<string, { roomId: string; playerIds: string[] }>();

  constructor(io: Server) {
    this.io = io;
  }

  public getSessionSummaries(): SessionSummary[] {
    const list: SessionSummary[] = [];
    for (const room of this.rooms.values()) {
      const host = room.members.find((m) => m.id === room.hostPlayerId) ?? room.members[0];
      list.push({
        roomId: room.roomId,
        name: room.name,
        hostName: host?.name ?? 'Explorer',
        mode: room.mode,
        status: room.status,
        playerCount: room.members.length,
        maxPlayers: 4,
      });
    }
    return list;
  }

  private toSnapshot(room: InternalRoom): RoomSnapshot {
    return {
      roomId: room.roomId,
      name: room.name,
      hostPlayerId: room.hostPlayerId,
      mode: room.mode,
      status: room.status,
      members: room.members.map(({ socketId: _s, ...rest }) => rest),
      gameState: room.gameState,
      turnSecondsLeft: room.turnSecondsLeft,
    };
  }

  private broadcastLobby() {
    this.io.emit('lobby:sessions', this.getSessionSummaries());
  }

  private broadcastRoom(room: InternalRoom) {
    this.io.to(room.roomId).emit('room:snapshot', this.toSnapshot(room));
  }

  private emitEvent(room: InternalRoom, event: ServerAnimEvent) {
    this.io.to(room.roomId).emit('room:event', event);
  }

  private clearTurnTimer(room: InternalRoom) {
    if (room.turnInterval) {
      clearInterval(room.turnInterval);
      room.turnInterval = null;
    }
    room.turnSecondsLeft = null;
  }

  private startTurnTimer(room: InternalRoom) {
    this.clearTurnTimer(room);
    if (room.status !== 'playing' || !room.gameState) return;
    if (room.gameState.phase !== 'waiting_roll') return;

    room.turnSecondsLeft = TURN_DURATION_SECONDS;
    this.io.to(room.roomId).emit('room:timer', {
      roomId: room.roomId,
      turnSecondsLeft: room.turnSecondsLeft,
    });

    room.turnInterval = setInterval(() => {
      if (!this.rooms.has(room.roomId)) {
        this.clearTurnTimer(room);
        return;
      }
      if (room.turnSecondsLeft === null) return;
      room.turnSecondsLeft -= 1;

      this.io.to(room.roomId).emit('room:timer', {
        roomId: room.roomId,
        turnSecondsLeft: Math.max(0, room.turnSecondsLeft),
      });

      if (room.turnSecondsLeft <= 0) {
        this.clearTurnTimer(room);
        if (room.gameState && room.gameState.phase === 'waiting_roll' && !room.isResolvingAction) {
          const active = room.gameState.players[room.gameState.currentPlayerIndex];
          if (active) {
            void this.executeRollDice(room, active.id, true);
          }
        }
      }
    }, 1000);
  }

  public createRoom(socketId: string, payload: CreateRoomPayload): { snapshot: RoomSnapshot; playerId: string } {
    this.leaveCurrentRoom(socketId);

    const roomId = generateRoomCode(new Set(this.rooms.keys()));
    const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;

    const hostMember: RoomMember & { socketId: string | null } = {
      id: playerId,
      name: payload.playerName.trim() || 'Player 1',
      avatar: payload.avatar,
      color: payload.color,
      connected: true,
      isHost: true,
      socketId,
    };

    const room: InternalRoom = {
      roomId,
      name: payload.roomName.trim() || `${hostMember.name}'s Castle`,
      hostPlayerId: playerId,
      mode: payload.mode,
      status: 'lobby',
      members: [hostMember],
      gameState: null,
      turnSecondsLeft: null,
      turnInterval: null,
      isResolvingAction: false,
    };

    this.rooms.set(roomId, room);
    this.socketToRoom.set(socketId, { roomId, playerIds: [playerId] });
    this.broadcastLobby();
    return { snapshot: this.toSnapshot(room), playerId };
  }

  public joinRoom(
    socketId: string,
    payload: JoinRoomPayload
  ): { ok: true; snapshot: RoomSnapshot; playerId: string } | { ok: false; error: string } {
    const code = payload.roomId.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Castle room not found. Check the code or pick an active session!' };
    }
    if (room.status !== 'lobby') {
      return { ok: false, error: 'That game has already started!' };
    }
    if (room.members.length >= 4) {
      return { ok: false, error: 'This castle is full (max 4 explorers)!' };
    }

    this.leaveCurrentRoom(socketId);

    const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;
    const member: RoomMember & { socketId: string | null } = {
      id: playerId,
      name: payload.playerName.trim() || `Player ${room.members.length + 1}`,
      avatar: payload.avatar,
      color: payload.color,
      connected: true,
      isHost: false,
      socketId,
    };

    room.members.push(member);
    this.socketToRoom.set(socketId, { roomId: room.roomId, playerIds: [playerId] });
    this.broadcastRoom(room);
    this.broadcastLobby();

    return { ok: true, snapshot: this.toSnapshot(room), playerId };
  }

  public addLocalPlayer(
    socketId: string,
    payload: AddLocalPlayerPayload
  ): { ok: true; snapshot: RoomSnapshot; playerId: string; myPlayerIds: string[] } | { ok: false; error: string } {
    const link = this.socketToRoom.get(socketId);
    if (!link) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(link.roomId);
    if (!room || room.status !== 'lobby') {
      return { ok: false, error: 'Cannot add players right now.' };
    }
    if (room.members.length >= 4) {
      return { ok: false, error: 'Castle is full (max 4 explorers)!' };
    }

    const playerId = `p_${Math.random().toString(36).slice(2, 9)}`;
    const member: RoomMember & { socketId: string | null } = {
      id: playerId,
      name: payload.playerName.trim() || `Player ${room.members.length + 1}`,
      avatar: payload.avatar,
      color: payload.color,
      connected: true,
      isHost: false,
      socketId,
    };

    room.members.push(member);
    link.playerIds.push(playerId);
    this.broadcastRoom(room);
    this.broadcastLobby();

    return { ok: true, snapshot: this.toSnapshot(room), playerId, myPlayerIds: [...link.playerIds] };
  }

  public removeLocalPlayer(
    socketId: string,
    playerId: string
  ): { ok: boolean; myPlayerIds?: string[] } {
    const link = this.socketToRoom.get(socketId);
    if (!link) return { ok: false };
    const room = this.rooms.get(link.roomId);
    if (!room || room.status !== 'lobby') return { ok: false };
    // Never remove the primary player (index 0) via this action
    if (link.playerIds.length <= 1 || link.playerIds[0] === playerId) return { ok: false };
    if (!link.playerIds.includes(playerId)) return { ok: false };

    link.playerIds = link.playerIds.filter((id) => id !== playerId);
    room.members = room.members.filter((m) => m.id !== playerId);
    this.broadcastRoom(room);
    this.broadcastLobby();
    return { ok: true, myPlayerIds: [...link.playerIds] };
  }

  public updateProfile(socketId: string, payload: UpdateProfilePayload) {
    const link = this.socketToRoom.get(socketId);
    if (!link) return;
    const room = this.rooms.get(link.roomId);
    if (!room || room.status !== 'lobby') return;

    const targetId =
      payload.playerId && link.playerIds.includes(payload.playerId)
        ? payload.playerId
        : link.playerIds[0];
    const member = room.members.find((m) => m.id === targetId);
    if (!member) return;
    member.name = payload.playerName.trim() || member.name;
    member.avatar = payload.avatar;
    member.color = payload.color;

    this.broadcastRoom(room);
    this.broadcastLobby();
  }

  public startGame(socketId: string): { ok: boolean; error?: string } {
    const link = this.socketToRoom.get(socketId);
    if (!link) return { ok: false, error: 'Not in a room.' };
    const room = this.rooms.get(link.roomId);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (!link.playerIds.includes(room.hostPlayerId)) {
      return { ok: false, error: 'Only the room host can start the game.' };
    }
    if (room.members.length < 2) {
      return { ok: false, error: 'Add a local player or wait for another explorer to join!' };
    }

    room.status = 'playing';
    room.gameState = createInitialGameState(
      room.members.map((m) => ({
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        color: m.color,
      })),
      room.mode
    );

    this.broadcastRoom(room);
    this.broadcastLobby();
    this.startTurnTimer(room);
    return { ok: true };
  }

  public playAgain(socketId: string) {
    const link = this.socketToRoom.get(socketId);
    if (!link) return;
    const room = this.rooms.get(link.roomId);
    if (!room || !link.playerIds.includes(room.hostPlayerId)) return;

    this.clearTurnTimer(room);
    room.isResolvingAction = false;
    room.status = 'playing';
    room.gameState = createInitialGameState(
      room.members.map((m) => ({
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        color: m.color,
      })),
      room.mode
    );

    this.broadcastRoom(room);
    this.broadcastLobby();
    this.startTurnTimer(room);
  }

  public handleRollDice(socketId: string) {
    const link = this.socketToRoom.get(socketId);
    if (!link) return;
    const room = this.rooms.get(link.roomId);
    if (!room || !room.gameState || room.status !== 'playing') return;
    if (room.isResolvingAction || room.gameState.phase !== 'waiting_roll') return;

    const currentPlayer = room.gameState.players[room.gameState.currentPlayerIndex];
    if (!currentPlayer || !link.playerIds.includes(currentPlayer.id)) return;

    void this.executeRollDice(room, currentPlayer.id, false);
  }

  public handleUseItem(socketId: string, itemId: MagicItemType) {
    const link = this.socketToRoom.get(socketId);
    if (!link) return;
    const room = this.rooms.get(link.roomId);
    if (!room || !room.gameState || room.status !== 'playing') return;
    if (room.isResolvingAction || room.gameState.phase !== 'waiting_roll') return;

    const currentPlayer = room.gameState.players[room.gameState.currentPlayerIndex];
    if (!currentPlayer || !link.playerIds.includes(currentPlayer.id)) return;

    void this.executeUseItem(room, currentPlayer.id, itemId);
  }

  private advanceTurn(room: InternalRoom) {
    if (!room.gameState) return;
    const nextIdx = (room.gameState.currentPlayerIndex + 1) % room.gameState.players.length;
    const nextPlayer = room.gameState.players[nextIdx];
    room.gameState = {
      ...room.gameState,
      phase: 'waiting_roll',
      currentPlayerIndex: nextIdx,
      bannerText: `${nextPlayer.name}'s turn! Roll the Haunted Die!`,
      bannerTone: 'info',
    };
    this.broadcastRoom(room);
    this.startTurnTimer(room);
  }

  private async triggerSkullSequence(room: InternalRoom, reasonText: string) {
    if (!room.gameState) return;

    const targetRoom = pickSkullTrapRoom(room.gameState.players);
    const roomInfo = ROOM_METADATA[targetRoom];

    room.gameState = {
      ...room.gameState,
      phase: 'skull_dropping',
      lastTrapRoom: null,
      bannerText: `${reasonText} Dropping the Glowing Skull...`,
      bannerTone: 'spooky',
    };
    this.broadcastRoom(room);
    this.emitEvent(room, { type: 'sound', cue: 'ghost_laugh' });
    await sleep(300);

    this.emitEvent(room, { type: 'sound', cue: 'skull_rattle' });
    this.emitEvent(room, { type: 'skull_drop', room: targetRoom });

    // Wait for tower rattle, then announce trap hit
    await sleep(1100);
    if (!room.gameState) return;

    room.gameState = {
      ...room.gameState,
      lastTrapRoom: targetRoom,
      bannerText: `${roomInfo.emoji} ${roomInfo.spookMessage}`,
      bannerTone: 'spooky',
    };
    this.broadcastRoom(room);
    await sleep(1400);

    if (!room.gameState) return;
    const result = evaluateTrapRoom(room.gameState.players, targetRoom);

    if (result.shieldedPlayerIds.length > 0) {
      this.emitEvent(room, { type: 'sound', cue: 'shield_block' });
      const names = result.shieldedPlayerIds
        .map((id) => room.gameState!.players.find((p) => p.id === id)?.name)
        .filter(Boolean)
        .join(' & ');

      room.gameState = {
        ...room.gameState,
        players: room.gameState.players.map((p) => {
          if (!result.shieldedPlayerIds.includes(p.id)) return p;
          const idx = p.items.indexOf('shield');
          const nextItems = [...p.items];
          if (idx >= 0) nextItems.splice(idx, 1);
          return { ...p, items: nextItems, itemsUsed: p.itemsUsed + 1 };
        }),
        bannerText: `🛡️ ${names} blocked the ${roomInfo.trapName} with a Ghost Shield!`,
        bannerTone: 'magic',
      };
      this.broadcastRoom(room);
      await sleep(1400);
    }

    if (result.spookedPlayers.length > 0) {
      // Trigger dramatic trap cutscene & camera zoom on caught explorers before launching them!
      this.emitEvent(room, {
        type: 'trap_cutscene',
        room: targetRoom,
        victimIds: result.spookedPlayers.map((s) => s.playerId),
      });
      this.emitEvent(room, { type: 'sound', cue: 'spooked' });
      await sleep(2600);

      const spookedNames = result.spookedPlayers
        .map((s) => room.gameState!.players.find((p) => p.id === s.playerId)?.name)
        .filter(Boolean)
        .join(' & ');

      room.gameState = {
        ...room.gameState,
        phase: 'spooking',
        players: room.gameState.players.map((p) => {
          const hit = result.spookedPlayers.find((s) => s.playerId === p.id);
          if (!hit) return p;
          return { ...p, tileIndex: hit.toTile, timesSpooked: p.timesSpooked + 1 };
        }),
        bannerText: `👻 BOO! ${spookedNames} got spooked back to safety!`,
        bannerTone: 'spooky',
      };
      this.broadcastRoom(room);

      for (const hit of result.spookedPlayers) {
        this.emitEvent(room, {
          type: 'pawn_move',
          playerId: hit.playerId,
          fromTile: hit.fromTile,
          toTile: hit.toTile,
          spooked: true,
        });
      }
      await sleep(1250);
    } else if (result.shieldedPlayerIds.length === 0) {
      room.gameState = {
        ...room.gameState,
        bannerText: `Phew! Nobody was caught in the ${roomInfo.name}!`,
        bannerTone: 'info',
      };
      this.broadcastRoom(room);
      await sleep(1100);
    }
  }

  private async moveActivePlayer(room: InternalRoom, steps: number, labelPrefix?: string) {
    if (!room.gameState) return;
    const player = room.gameState.players[room.gameState.currentPlayerIndex];
    const fromTile = player.tileIndex;
    const toTile = clampTileIndex(fromTile + steps);

    room.gameState = {
      ...room.gameState,
      phase: 'moving',
      players: room.gameState.players.map((p, idx) =>
        idx === room.gameState!.currentPlayerIndex
          ? { ...p, tileIndex: toTile, activeBoost: 0 }
          : p
      ),
      bannerText: labelPrefix
        ? `${labelPrefix} ${player.name} moves ${steps} spaces!`
        : `${player.name} moves ${steps} space${steps === 1 ? '' : 's'}!`,
      bannerTone: 'info',
    };
    this.broadcastRoom(room);
    this.emitEvent(room, {
      type: 'pawn_move',
      playerId: player.id,
      fromTile,
      toTile,
    });

    const moveDurationMs = Math.max(450, Math.abs(toTile - fromTile) * 290 + 250);
    await sleep(moveDurationMs);

    if (!room.gameState) return;

    // Check Victory!
    if (toTile >= FINISH_TILE_INDEX) {
      room.status = 'finished';
      room.gameState = {
        ...room.gameState,
        phase: 'victory',
        winnerId: player.id,
        bannerText: `🏆 ${player.name} slammed the Ghost's Coffin shut and WINS!`,
        bannerTone: 'victory',
      };
      this.emitEvent(room, { type: 'sound', cue: 'victory' });
      this.broadcastRoom(room);
      this.broadcastLobby();
      return;
    }

    const landedTile = BOARD_TILES[toTile];

    if (landedTile.type === 'chest' && room.gameState.mode === 'magic') {
      const latestPlayer = room.gameState.players[room.gameState.currentPlayerIndex];
      if (latestPlayer.items.length < 2) {
        const newItem = pickRandomMagicItem(latestPlayer.items);
        const itemInfo = MAGIC_ITEMS[newItem];
        room.gameState = {
          ...room.gameState,
          players: room.gameState.players.map((p, idx) =>
            idx === room.gameState!.currentPlayerIndex
              ? { ...p, items: [...p.items, newItem] }
              : p
          ),
          bannerText: `✨ ${player.name} opened a Magic Chest and found ${itemInfo.emoji} ${itemInfo.name}!`,
          bannerTone: 'magic',
        };
        this.emitEvent(room, { type: 'sound', cue: 'magic_item' });
        this.emitEvent(room, {
          type: 'callout',
          emoji: itemInfo.emoji,
          title: `${player.name} found ${itemInfo.name}!`,
          subtitle: itemInfo.description,
          tone: 'magic',
          durationMs: 3600,
        });
        this.broadcastRoom(room);
        await sleep(3600);
      } else {
        room.gameState = {
          ...room.gameState,
          bannerText: `✨ ${player.name}'s item belt is full (max 2 items)!`,
          bannerTone: 'info',
        };
        this.broadcastRoom(room);
        await sleep(1000);
      }
    } else if (landedTile.type === 'ghost') {
      this.emitEvent(room, { type: 'sound', cue: 'ghost_laugh' });
      this.emitEvent(room, {
        type: 'callout',
        emoji: '💀',
        title: 'GHOST TRAP TILE!',
        subtitle: `${player.name} stepped on a haunted green space — dropping the skull!`,
        tone: 'spooky',
        durationMs: 2600,
      });
      await sleep(2600);
      await this.triggerSkullSequence(room, `💀 ${player.name} stepped on a Ghost Trap!`);
    } else {
      await sleep(450);
    }

    this.advanceTurn(room);
  }

  private async executeRollDice(room: InternalRoom, playerId: string, autoRolled: boolean) {
    if (!room.gameState || room.isResolvingAction) return;
    room.isResolvingAction = true;
    this.clearTurnTimer(room);

    try {
      const player = room.gameState.players[room.gameState.currentPlayerIndex];
      if (!player || player.id !== playerId) return;

      room.gameState = {
        ...room.gameState,
        phase: 'rolling',
        bannerText: autoRolled
          ? `⏰ Time's up! Auto-rolling for ${player.name}...`
          : `🎲 ${player.name} is rolling the Haunted Die...`,
        bannerTone: 'info',
      };
      this.broadcastRoom(room);
      this.emitEvent(room, {
        type: 'dice_rolling',
        playerId: player.id,
        boostBonus: player.activeBoost,
        autoRolled,
      });

      await sleep(850);
      if (!room.gameState) return;

      const roll = rollHauntedDie();
      room.gameState = { ...room.gameState, lastRoll: roll };
      this.broadcastRoom(room);
      this.emitEvent(room, {
        type: 'dice_landed',
        playerId: player.id,
        result: roll,
        boostBonus: player.activeBoost,
      });

      if (roll.kind === 'ghost') {
        this.emitEvent(room, { type: 'sound', cue: 'ghost_laugh' });
        await sleep(1850);
        await this.triggerSkullSequence(room, `👻 ${player.name} rolled the GHOST SKULL!`);
        this.advanceTurn(room);
        return;
      }

      await sleep(1250);
      const totalSteps = roll.value + player.activeBoost;
      const prefix =
        player.activeBoost > 0
          ? `⚡ Rolled ${roll.value} + ${player.activeBoost} Turbo Boost!`
          : `🎲 Rolled a ${roll.value}!`;
      await this.moveActivePlayer(room, totalSteps, prefix);
    } finally {
      room.isResolvingAction = false;
    }
  }

  private async executeUseItem(room: InternalRoom, playerId: string, itemId: MagicItemType) {
    if (!room.gameState || room.isResolvingAction) return;
    const player = room.gameState.players[room.gameState.currentPlayerIndex];
    if (!player || player.id !== playerId) return;

    const itemIdx = player.items.indexOf(itemId);
    if (itemIdx < 0) return;

    const removeItem = (state: GameState): GameState => ({
      ...state,
      players: state.players.map((p, idx) => {
        if (idx !== state.currentPlayerIndex) return p;
        const nextItems = [...p.items];
        nextItems.splice(itemIdx, 1);
        return { ...p, items: nextItems, itemsUsed: p.itemsUsed + 1 };
      }),
    });

    if (itemId === 'boost') {
      this.emitEvent(room, { type: 'sound', cue: 'magic_item' });
      const base = removeItem(room.gameState);
      room.gameState = {
        ...base,
        players: base.players.map((p, idx) =>
          idx === base.currentPlayerIndex ? { ...p, activeBoost: p.activeBoost + 2 } : p
        ),
        bannerText: `⚡ ${player.name} strapped on Turbo Boots! (+2 to next roll!)`,
        bannerTone: 'magic',
      };
      this.broadcastRoom(room);
      return;
    }

    room.isResolvingAction = true;
    this.clearTurnTimer(room);

    try {
      if (itemId === 'key') {
        this.emitEvent(room, { type: 'sound', cue: 'magic_item' });
        room.gameState = removeItem(room.gameState);
        await this.moveActivePlayer(room, 4, `🔑 ${player.name} used the Skeleton Key!`);
      } else if (itemId === 'whistle') {
        room.gameState = removeItem(room.gameState);
        this.emitEvent(room, { type: 'sound', cue: 'ghost_laugh' });
        this.emitEvent(room, {
          type: 'callout',
          emoji: '👻',
          title: 'BOO WHISTLE!',
          subtitle: `${player.name} summoned the Glowing Skull on purpose!`,
          tone: 'spooky',
          durationMs: 2400,
        });
        await sleep(2400);
        await this.triggerSkullSequence(room, `👻 ${player.name} blew the Boo Whistle!`);
        if (room.gameState) {
          room.gameState = {
            ...room.gameState,
            phase: 'waiting_roll',
            bannerText: `${player.name}, now roll the Haunted Die!`,
            bannerTone: 'info',
          };
          this.broadcastRoom(room);
          this.startTurnTimer(room);
        }
      }
    } finally {
      room.isResolvingAction = false;
    }
  }

  public leaveCurrentRoom(socketId: string): string | null {
    const link = this.socketToRoom.get(socketId);
    if (!link) return null;
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(link.roomId);
    if (!room) return null;

    if (room.status === 'lobby') {
      room.members = room.members.filter((m) => !link.playerIds.includes(m.id));
      if (room.members.length === 0) {
        this.clearTurnTimer(room);
        this.rooms.delete(room.roomId);
      } else {
        if (link.playerIds.includes(room.hostPlayerId)) {
          room.hostPlayerId = room.members[0].id;
          room.members[0].isHost = true;
        }
        this.broadcastRoom(room);
      }
    } else {
      // Mid-game disconnect: mark disconnected so 30s auto-roll keeps game alive!
      for (const m of room.members) {
        if (link.playerIds.includes(m.id)) {
          m.connected = false;
          m.socketId = null;
        }
      }
      const anyConnected = room.members.some((m) => m.connected);
      if (!anyConnected) {
        this.clearTurnTimer(room);
        this.rooms.delete(room.roomId);
      } else {
        this.broadcastRoom(room);
      }
    }

    this.broadcastLobby();
    return link.roomId;
  }
}
