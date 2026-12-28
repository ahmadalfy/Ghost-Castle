import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  BOARD_TILES,
  FINISH_TILE_INDEX,
  MAGIC_ITEMS,
  ROOM_METADATA,
} from './game/boardData';
import {
  clampTileIndex,
  createInitialGameState,
  evaluateTrapRoom,
  pickRandomMagicItem,
  pickSkullTrapRoom,
  rollHauntedDie,
} from './game/engine';
import {
  AddLocalPlayerPayload,
  CreateRoomPayload,
  JoinRoomPayload,
  RoomSnapshot,
  ServerAnimEvent,
  SessionSummary,
  UpdateProfilePayload,
} from './game/networkTypes';
import { soundEngine } from './game/soundEngine';
import { BoardTheme, GameMode, GameState, MagicItemType, PlayerConfig, RoomId } from './game/types';
import { CameraPreset, GhostCastleScene } from './scene/GhostCastleScene';
import { BoardViewMode, SetupScreen } from './components/SetupScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { Board2D } from './components/Board2D';
import { GameHUD } from './components/GameHUD';
import { VictoryModal } from './components/VictoryModal';
import {
  CenterCallout,
  DiceOverlayState,
  HauntedDiceOverlay,
} from './components/HauntedDiceOverlay';
import {
  TrapCutsceneData,
  TrapCutsceneOverlay,
} from './components/TrapCutsceneOverlay';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type ScreenMode = 'lobby' | 'local_setup' | 'playing_local' | 'playing_online';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('lobby');
  const [viewMode, setViewMode] = useState<BoardViewMode>('3d');
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('simplified');
  const [muted, setMuted] = useState(false);
  const [ambienceOn, setAmbienceOn] = useState(false);

  // Local pass-and-play state
  const [localConfigs, setLocalConfigs] = useState<{
    players: PlayerConfig[];
    mode: GameMode;
  } | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);

  // Online multiplayer state
  const [serverConnected, setServerConnected] = useState(false);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [onlineRoom, setOnlineRoom] = useState<RoomSnapshot | null>(null);
  const [myPlayerIds, setMyPlayerIds] = useState<string[]>([]);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  // Overlays
  const [diceOverlay, setDiceOverlay] = useState<DiceOverlayState | null>(null);
  const [centerCallout, setCenterCallout] = useState<CenterCallout | null>(null);
  const [trapCutscene, setTrapCutscene] = useState<TrapCutsceneData | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GhostCastleScene | null>(null);
  const calloutDismissRef = useRef<(() => void) | null>(null);
  const cutsceneDismissRef = useRef<(() => void) | null>(null);
  const lastTurnPlayerIdRef = useRef<string | null>(null);

  const activeGameMode: GameMode | null =
    screen === 'playing_online'
      ? onlineRoom?.mode ?? null
      : screen === 'playing_local'
        ? localConfigs?.mode ?? null
        : null;

  const isPlaying = screen === 'playing_local' || screen === 'playing_online';

  const commitState = (updater: (prev: GameState) => GameState): GameState => {
    const next = updater(stateRef.current!);
    stateRef.current = next;
    setGameState(next);
    return next;
  };

  const dismissCallout = () => {
    if (calloutDismissRef.current) {
      soundEngine.playClick();
      calloutDismissRef.current();
    } else {
      setCenterCallout(null);
    }
  };

  const showCalloutAndWait = (
    callout: Omit<CenterCallout, 'durationMs'>,
    durationMs = 5000
  ): Promise<void> => {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        calloutDismissRef.current = null;
        setCenterCallout(null);
        resolve();
      };
      const timer = window.setTimeout(finish, durationMs);
      calloutDismissRef.current = finish;
      setCenterCallout({ ...callout, durationMs });
    });
  };

  const dismissCutscene = () => {
    if (cutsceneDismissRef.current) {
      soundEngine.playClick();
      cutsceneDismissRef.current();
    } else {
      setTrapCutscene(null);
    }
  };

  const showTrapCutsceneAndWait = (
    room: RoomId,
    victimIds: string[],
    durationMs = 2800
  ): Promise<void> => {
    const state = stateRef.current;
    if (!state || victimIds.length === 0) return Promise.resolve();
    const victims = victimIds
      .map((id) => state.players.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    if (victims.length === 0) return Promise.resolve();

    // Zoom 3D camera right onto the caught explorer & give them a shocked expression!
    if (sceneRef.current) {
      sceneRef.current.zoomOnVictim(victims[0].id);
      victims.forEach((v) => sceneRef.current?.setPawnShocked(v.id, true));
    }

    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        cutsceneDismissRef.current = null;
        setTrapCutscene(null);
        victims.forEach((v) => sceneRef.current?.setPawnShocked(v.id, false));
        resolve();
      };
      const timer = window.setTimeout(finish, durationMs);
      cutsceneDismissRef.current = finish;
      setTrapCutscene({ room, victims, durationMs });
    });
  };

  // Preload optional CC0 custom sound files from /sounds/ if present
  useEffect(() => {
    soundEngine.preloadCustomSounds();
  }, []);

  // === SOCKET.IO CONNECTION FOR MULTI-DEVICE PLAY ===
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setServerConnected(true);
      socket.emit('lobby:list');
    });

    socket.on('disconnect', () => {
      setServerConnected(false);
    });

    socket.on('lobby:sessions', (list: SessionSummary[]) => {
      setSessions(list);
    });

    socket.on('room:timer', (data: { roomId: string; turnSecondsLeft: number }) => {
      setTurnSecondsLeft(data.turnSecondsLeft);
    });

    socket.on('room:snapshot', (snapshot: RoomSnapshot) => {
      setOnlineRoom(snapshot);
      setTurnSecondsLeft(snapshot.turnSecondsLeft);

      if (snapshot.status === 'playing' || snapshot.status === 'finished') {
        if (snapshot.gameState) {
          const prevPhase = stateRef.current?.phase;
          stateRef.current = snapshot.gameState;
          setGameState(snapshot.gameState);
          setScreen('playing_online');

          const active =
            snapshot.gameState.players[snapshot.gameState.currentPlayerIndex];
          if (sceneRef.current) {
            sceneRef.current.syncPlayers(snapshot.gameState.players, active?.id ?? null);
            if (snapshot.gameState.phase === 'victory' && prevPhase !== 'victory') {
              sceneRef.current.triggerVictoryCoffin();
            } else if (
              snapshot.gameState.phase === 'waiting_roll' &&
              active &&
              lastTurnPlayerIdRef.current !== active.id
            ) {
              lastTurnPlayerIdRef.current = active.id;
              sceneRef.current.focusOnQuarterForTile(active.tileIndex);
            }
          }
        }
      }
    });

    socket.on('room:event', (ev: ServerAnimEvent) => {
      if (ev.type === 'dice_rolling') {
        soundEngine.playDiceRoll();
        setDiceOverlay({ status: 'rolling', result: null, boostBonus: ev.boostBonus });
      } else if (ev.type === 'dice_landed') {
        setDiceOverlay({ status: 'landed', result: ev.result, boostBonus: ev.boostBonus });
        window.setTimeout(
          () => setDiceOverlay(null),
          ev.result.kind === 'ghost' ? 1800 : 1200
        );
      } else if (ev.type === 'pawn_move') {
        if (sceneRef.current && stateRef.current) {
          void sceneRef.current.animatePawnMove(
            ev.playerId,
            ev.fromTile,
            ev.toTile,
            stateRef.current.players,
            {
              spooked: ev.spooked,
              onStep: (idx) => soundEngine.playHop(idx),
            }
          );
        } else if (!ev.spooked) {
          soundEngine.playHop(1);
        }
      } else if (ev.type === 'skull_drop') {
        if (sceneRef.current) {
          void sceneRef.current.animateSkullDrop(ev.room, () => {
            soundEngine.playTrapTrigger(ev.room);
          });
        } else {
          window.setTimeout(() => soundEngine.playTrapTrigger(ev.room), 950);
        }
      } else if (ev.type === 'trap_cutscene') {
        void showTrapCutsceneAndWait(ev.room, ev.victimIds, 2500);
      } else if (ev.type === 'callout') {
        void showCalloutAndWait(
          {
            emoji: ev.emoji,
            title: ev.title,
            subtitle: ev.subtitle,
            tone: ev.tone,
          },
          ev.durationMs
        );
      } else if (ev.type === 'sound') {
        if (ev.cue === 'ghost_laugh') soundEngine.playGhostLaugh();
        else if (ev.cue === 'skull_rattle') soundEngine.playSkullRattle();
        else if (ev.cue === 'shield_block') soundEngine.playShieldBlock();
        else if (ev.cue === 'spooked') soundEngine.playSpooked();
        else if (ev.cue === 'magic_item') soundEngine.playMagicItem();
        else if (ev.cue === 'victory') soundEngine.playVictory();
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  // === INITIALIZE / DISPOSE 3D SCENE ===
  useEffect(() => {
    if (!isPlaying || !activeGameMode || viewMode !== '3d' || !canvasHostRef.current) {
      return;
    }

    const scene = new GhostCastleScene(canvasHostRef.current, activeGameMode, boardTheme);
    sceneRef.current = scene;

    if (stateRef.current) {
      const active = stateRef.current.players[stateRef.current.currentPlayerIndex];
      scene.syncPlayers(stateRef.current.players, active?.id ?? null);
      if (stateRef.current.phase === 'victory') {
        scene.triggerVictoryCoffin();
      } else if (active) {
        lastTurnPlayerIdRef.current = active.id;
        scene.focusOnQuarterForTile(active.tileIndex);
      }
    }

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [isPlaying, activeGameMode, viewMode, boardTheme]);

  // === LOBBY ACTIONS ===
  const handleCreateRoom = (payload: CreateRoomPayload) => {
    setLobbyError(null);
    socketRef.current?.emit(
      'room:create',
      payload,
      (res: { ok: boolean; snapshot?: RoomSnapshot; playerId?: string }) => {
        if (res.ok && res.snapshot && res.playerId) {
          setOnlineRoom(res.snapshot);
          setMyPlayerIds([res.playerId]);
        }
      }
    );
  };

  const handleJoinRoom = (payload: JoinRoomPayload) => {
    setLobbyError(null);
    socketRef.current?.emit(
      'room:join',
      payload,
      (res: { ok: boolean; snapshot?: RoomSnapshot; playerId?: string; error?: string }) => {
        if (res.ok && res.snapshot && res.playerId) {
          setOnlineRoom(res.snapshot);
          setMyPlayerIds([res.playerId]);
        } else {
          setLobbyError(res.error ?? 'Could not join room.');
        }
      }
    );
  };

  const handleAddLocalPlayer = (payload: AddLocalPlayerPayload) => {
    setLobbyError(null);
    socketRef.current?.emit(
      'room:add_local_player',
      payload,
      (res: { ok: boolean; snapshot?: RoomSnapshot; myPlayerIds?: string[]; error?: string }) => {
        if (res.ok && res.snapshot && res.myPlayerIds) {
          setOnlineRoom(res.snapshot);
          setMyPlayerIds(res.myPlayerIds);
        } else if (res.error) {
          setLobbyError(res.error);
        }
      }
    );
  };

  const handleRemoveLocalPlayer = (playerId: string) => {
    socketRef.current?.emit(
      'room:remove_local_player',
      { playerId },
      (res: { ok: boolean; myPlayerIds?: string[] }) => {
        if (res.ok && res.myPlayerIds) {
          setMyPlayerIds(res.myPlayerIds);
        }
      }
    );
  };

  const handleUpdateProfile = (payload: UpdateProfilePayload) => {
    socketRef.current?.emit('room:update_profile', payload);
  };

  const handleStartOnlineGame = () => {
    setLobbyError(null);
    socketRef.current?.emit('room:start', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) {
        setLobbyError(res.error);
      }
    });
  };

  const handleLeaveOnlineRoom = () => {
    soundEngine.playClick();
    socketRef.current?.emit('room:leave');
    setOnlineRoom(null);
    setMyPlayerIds([]);
    setTurnSecondsLeft(null);
    stateRef.current = null;
    setGameState(null);
    setDiceOverlay(null);
    setCenterCallout(null);
    setScreen('lobby');
  };

  // === LOCAL PASS-AND-PLAY ACTIONS ===
  const handleStartLocalGame = (
    players: PlayerConfig[],
    mode: GameMode,
    chosenView: BoardViewMode
  ) => {
    const initial = createInitialGameState(players, mode);
    stateRef.current = initial;
    setViewMode(chosenView);
    setGameState(initial);
    setLocalConfigs({ players, mode });
    setScreen('playing_local');
  };

  const handlePlayAgain = () => {
    if (screen === 'playing_online') {
      soundEngine.playGhostLaugh();
      sceneRef.current?.resetCoffin();
      socketRef.current?.emit('room:play_again');
      return;
    }
    if (!localConfigs) return;
    soundEngine.playGhostLaugh();
    const initial = createInitialGameState(localConfigs.players, localConfigs.mode);
    stateRef.current = initial;
    setGameState(initial);
    sceneRef.current?.resetCoffin();
    sceneRef.current?.syncPlayers(initial.players, initial.players[0].id);
    sceneRef.current?.focusOnQuarterForTile(0);
  };

  const handleRestartToLobby = () => {
    if (screen === 'playing_online') {
      handleLeaveOnlineRoom();
      return;
    }
    soundEngine.playClick();
    stateRef.current = null;
    setGameState(null);
    setLocalConfigs(null);
    setScreen('lobby');
  };

  const handleToggleViewMode = () => {
    soundEngine.playClick();
    setViewMode((prev) => (prev === '3d' ? '2d' : '3d'));
  };

  const handleToggleBoardTheme = () => {
    soundEngine.playClick();
    setBoardTheme((prev) =>
      prev === 'simplified' ? 'classic1985' : prev === 'classic1985' ? 'scary' : 'simplified'
    );
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleToggleAmbience = () => {
    const next = !ambienceOn;
    setAmbienceOn(next);
    soundEngine.setAmbienceEnabled(next);
  };

  // === LOCAL GAME TURN LOGIC ===
  const advanceLocalTurn = () => {
    const updated = commitState((prev) => {
      const nextIdx = (prev.currentPlayerIndex + 1) % prev.players.length;
      const nextPlayer = prev.players[nextIdx];
      return {
        ...prev,
        phase: 'waiting_roll',
        currentPlayerIndex: nextIdx,
        bannerText: `${nextPlayer.name}'s turn! Roll the Haunted Die!`,
        bannerTone: 'info',
      };
    });
    const nextPlayer = updated.players[updated.currentPlayerIndex];
    sceneRef.current?.syncPlayers(updated.players, nextPlayer.id);
    sceneRef.current?.focusOnQuarterForTile(nextPlayer.tileIndex);
  };

  const triggerLocalSkullSequence = async (reasonText: string) => {
    const current = stateRef.current;
    if (!current) return;

    const targetRoom = pickSkullTrapRoom(current.players);
    const roomInfo = ROOM_METADATA[targetRoom];

    commitState((prev) => ({
      ...prev,
      phase: 'skull_dropping',
      lastTrapRoom: null,
      bannerText: `${reasonText} Dropping the Glowing Skull...`,
      bannerTone: 'spooky',
    }));

    soundEngine.playGhostLaugh();
    await sleep(300);
    soundEngine.playSkullRattle();

    if (sceneRef.current) {
      await sceneRef.current.animateSkullDrop(targetRoom, () => {
        soundEngine.playTrapTrigger(targetRoom);
        commitState((prev) => ({
          ...prev,
          lastTrapRoom: targetRoom,
          bannerText: `${roomInfo.emoji} ${roomInfo.spookMessage}`,
          bannerTone: 'spooky',
        }));
      });
    } else {
      await sleep(850);
      soundEngine.playTrapTrigger(targetRoom);
      commitState((prev) => ({
        ...prev,
        lastTrapRoom: targetRoom,
        bannerText: `${roomInfo.emoji} ${roomInfo.spookMessage}`,
        bannerTone: 'spooky',
      }));
      await sleep(1450);
    }

    const latest = stateRef.current!;
    const result = evaluateTrapRoom(latest.players, targetRoom);

    if (result.shieldedPlayerIds.length > 0) {
      soundEngine.playShieldBlock();
      const names = result.shieldedPlayerIds
        .map((id) => latest.players.find((p) => p.id === id)?.name)
        .filter(Boolean)
        .join(' & ');

      commitState((prev) => ({
        ...prev,
        players: prev.players.map((p) => {
          if (!result.shieldedPlayerIds.includes(p.id)) return p;
          const shieldIdx = p.items.indexOf('shield');
          const nextItems = [...p.items];
          if (shieldIdx >= 0) nextItems.splice(shieldIdx, 1);
          return { ...p, items: nextItems, itemsUsed: p.itemsUsed + 1 };
        }),
        bannerText: `🛡️ ${names} blocked the ${roomInfo.trapName} with a Ghost Shield!`,
        bannerTone: 'magic',
      }));
      await sleep(1300);
    }

    if (result.spookedPlayers.length > 0) {
      soundEngine.playSpooked();
      await showTrapCutsceneAndWait(
        targetRoom,
        result.spookedPlayers.map((s) => s.playerId),
        2900
      );

      const spookedNames = result.spookedPlayers
        .map((s) => latest.players.find((p) => p.id === s.playerId)?.name)
        .filter(Boolean)
        .join(' & ');

      const updated = commitState((prev) => ({
        ...prev,
        phase: 'spooking',
        players: prev.players.map((p) => {
          const hit = result.spookedPlayers.find((s) => s.playerId === p.id);
          if (!hit) return p;
          return { ...p, tileIndex: hit.toTile, timesSpooked: p.timesSpooked + 1 };
        }),
        bannerText: `👻 BOO! ${spookedNames} got spooked back to safety!`,
        bannerTone: 'spooky',
      }));

      if (sceneRef.current) {
        await Promise.all(
          result.spookedPlayers.map((hit) =>
            sceneRef.current!.animatePawnMove(
              hit.playerId,
              hit.fromTile,
              hit.toTile,
              updated.players,
              { spooked: true }
            )
          )
        );
        sceneRef.current.syncPlayers(updated.players, updated.players[updated.currentPlayerIndex].id);
      } else {
        await sleep(650);
      }
      await sleep(750);
    } else if (result.shieldedPlayerIds.length === 0) {
      commitState((prev) => ({
        ...prev,
        bannerText: `Phew! Nobody was caught in the ${roomInfo.name}!`,
        bannerTone: 'info',
      }));
      await sleep(1100);
    }
  };

  const handleMoveLocalPlayer = async (steps: number, labelPrefix?: string) => {
    const state = stateRef.current;
    if (!state) return;

    const player = state.players[state.currentPlayerIndex];
    const fromTile = player.tileIndex;
    const toTile = clampTileIndex(fromTile + steps);

    let updated: GameState;
    if (sceneRef.current) {
      updated = commitState((prev) => ({
        ...prev,
        phase: 'moving',
        players: prev.players.map((p, idx) =>
          idx === prev.currentPlayerIndex
            ? { ...p, tileIndex: toTile, activeBoost: 0 }
            : p
        ),
        bannerText: labelPrefix
          ? `${labelPrefix} ${player.name} moves ${steps} spaces!`
          : `${player.name} moves ${steps} space${steps === 1 ? '' : 's'}!`,
        bannerTone: 'info',
      }));

      await sceneRef.current.animatePawnMove(player.id, fromTile, toTile, updated.players, {
        onStep: (idx) => soundEngine.playHop(idx),
      });
      sceneRef.current.syncPlayers(updated.players, player.id);
    } else {
      updated = commitState((prev) => ({
        ...prev,
        phase: 'moving',
        players: prev.players.map((p, idx) =>
          idx === prev.currentPlayerIndex ? { ...p, activeBoost: 0 } : p
        ),
        bannerText: labelPrefix
          ? `${labelPrefix} ${player.name} moves ${steps} spaces!`
          : `${player.name} moves ${steps} space${steps === 1 ? '' : 's'}!`,
        bannerTone: 'info',
      }));

      for (let t = fromTile + 1; t <= toTile; t++) {
        soundEngine.playHop(t - fromTile);
        updated = commitState((prev) => ({
          ...prev,
          players: prev.players.map((p, idx) =>
            idx === prev.currentPlayerIndex ? { ...p, tileIndex: t } : p
          ),
        }));
        await sleep(270);
      }
    }

    if (toTile >= FINISH_TILE_INDEX) {
      soundEngine.playVictory();
      sceneRef.current?.triggerVictoryCoffin();
      commitState((prev) => ({
        ...prev,
        phase: 'victory',
        winnerId: player.id,
        bannerText: `🏆 ${player.name} slammed the Ghost's Coffin shut and WINS!`,
        bannerTone: 'victory',
      }));
      return;
    }

    const landedTile = BOARD_TILES[toTile];

    if (landedTile.type === 'chest' && updated.mode === 'magic') {
      const currentP = stateRef.current!.players[stateRef.current!.currentPlayerIndex];
      if (currentP.items.length < 2) {
        const newItem = pickRandomMagicItem(currentP.items);
        const itemInfo = MAGIC_ITEMS[newItem];
        soundEngine.playMagicItem();
        commitState((prev) => ({
          ...prev,
          players: prev.players.map((p, idx) =>
            idx === prev.currentPlayerIndex
              ? { ...p, items: [...p.items, newItem] }
              : p
          ),
          bannerText: `✨ ${player.name} opened a Magic Chest and found ${itemInfo.emoji} ${itemInfo.name}!`,
          bannerTone: 'magic',
        }));
        await showCalloutAndWait(
          {
            emoji: itemInfo.emoji,
            title: `Found ${itemInfo.name}!`,
            subtitle: itemInfo.description,
            tone: 'magic',
          },
          5000
        );
      } else {
        commitState((prev) => ({
          ...prev,
          bannerText: `✨ ${player.name}'s item belt is full (max 2 items)!`,
          bannerTone: 'info',
        }));
        await sleep(950);
      }
    } else if (landedTile.type === 'ghost') {
      soundEngine.playGhostLaugh();
      await showCalloutAndWait(
        {
          emoji: '💀',
          title: 'GHOST TRAP TILE!',
          subtitle: `${player.name} stepped on a haunted green space — dropping the skull!`,
          tone: 'spooky',
        },
        4500
      );
      await triggerLocalSkullSequence(`💀 ${player.name} stepped on a Ghost Trap!`);
    } else {
      await sleep(450);
    }

    advanceLocalTurn();
  };

  const handleRollDice = async () => {
    if (screen === 'playing_online') {
      socketRef.current?.emit('room:roll_dice');
      return;
    }

    const state = stateRef.current;
    if (!state || state.phase !== 'waiting_roll') return;

    const player = state.players[state.currentPlayerIndex];
    soundEngine.playDiceRoll();

    commitState((prev) => ({
      ...prev,
      phase: 'rolling',
      bannerText: `🎲 ${player.name} is rolling the Haunted Die...`,
      bannerTone: 'info',
    }));

    setDiceOverlay({ status: 'rolling', result: null, boostBonus: player.activeBoost });
    await sleep(850);

    const roll = rollHauntedDie();
    commitState((prev) => ({ ...prev, lastRoll: roll }));

    setDiceOverlay({ status: 'landed', result: roll, boostBonus: player.activeBoost });
    if (roll.kind === 'ghost') {
      soundEngine.playGhostLaugh();
      await sleep(1900);
      setDiceOverlay(null);
      await triggerLocalSkullSequence(`👻 ${player.name} rolled the GHOST SKULL!`);
      advanceLocalTurn();
      return;
    }

    await sleep(1300);
    setDiceOverlay(null);

    const totalSteps = roll.value + player.activeBoost;
    const prefix =
      player.activeBoost > 0
        ? `⚡ Rolled ${roll.value} + ${player.activeBoost} Turbo Boost!`
        : `🎲 Rolled a ${roll.value}!`;
    await handleMoveLocalPlayer(totalSteps, prefix);
  };

  const handleUseItem = async (itemId: MagicItemType) => {
    if (screen === 'playing_online') {
      socketRef.current?.emit('room:use_item', { itemId });
      return;
    }

    const state = stateRef.current;
    if (!state || state.phase !== 'waiting_roll') return;

    const player = state.players[state.currentPlayerIndex];
    const itemIdx = player.items.indexOf(itemId);
    if (itemIdx < 0) return;

    const removeUsedItem = (prev: GameState): GameState => ({
      ...prev,
      players: prev.players.map((p, idx) => {
        if (idx !== prev.currentPlayerIndex) return p;
        const nextItems = [...p.items];
        nextItems.splice(itemIdx, 1);
        return { ...p, items: nextItems, itemsUsed: p.itemsUsed + 1 };
      }),
    });

    if (itemId === 'boost') {
      soundEngine.playMagicItem();
      commitState((prev) => {
        const base = removeUsedItem(prev);
        return {
          ...base,
          players: base.players.map((p, idx) =>
            idx === base.currentPlayerIndex ? { ...p, activeBoost: p.activeBoost + 2 } : p
          ),
          bannerText: `⚡ ${player.name} strapped on Turbo Boots! (+2 to next roll!)`,
          bannerTone: 'magic',
        };
      });
    } else if (itemId === 'key') {
      soundEngine.playMagicItem();
      commitState((prev) => removeUsedItem(prev));
      await handleMoveLocalPlayer(4, `🔑 ${player.name} used the Skeleton Key!`);
    } else if (itemId === 'whistle') {
      commitState((prev) => removeUsedItem(prev));
      soundEngine.playGhostLaugh();
      await showCalloutAndWait(
        {
          emoji: '👻',
          title: 'BOO WHISTLE!',
          subtitle: `${player.name} summoned the Glowing Skull on purpose!`,
          tone: 'spooky',
        },
        4500
      );
      await triggerLocalSkullSequence(`👻 ${player.name} blew the Boo Whistle!`);
      commitState((prev) => ({
        ...prev,
        phase: 'waiting_roll',
        bannerText: `${player.name}, now roll the Haunted Die!`,
        bannerTone: 'info',
      }));
    }
  };

  const handleCameraPreset = (preset: CameraPreset) => {
    soundEngine.playClick();
    sceneRef.current?.setCameraPreset(preset);
  };

  const handleFocusCurrentPlayer = () => {
    const state = stateRef.current;
    if (!state) return;
    soundEngine.playClick();
    const player = state.players[state.currentPlayerIndex];
    sceneRef.current?.focusOnPlayer(player.id);
  };

  // === RENDER SCREENS ===
  if (screen === 'lobby') {
    return (
      <LobbyScreen
        connected={serverConnected}
        sessions={sessions}
        activeRoom={onlineRoom}
        myPlayerIds={myPlayerIds}
        errorText={lobbyError}
        preferredView={viewMode}
        onChangePreferredView={setViewMode}
        onRefreshSessions={() => socketRef.current?.emit('lobby:list')}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onUpdateProfile={handleUpdateProfile}
        onAddLocalPlayer={handleAddLocalPlayer}
        onRemoveLocalPlayer={handleRemoveLocalPlayer}
        onStartOnlineGame={handleStartOnlineGame}
        onLeaveRoom={handleLeaveOnlineRoom}
        onOpenLocalSetup={() => setScreen('local_setup')}
      />
    );
  }

  if (screen === 'local_setup' || !gameState) {
    return (
      <SetupScreen
        onStartGame={handleStartLocalGame}
        onBackToLobby={() => setScreen('lobby')}
      />
    );
  }

  const currentPlayer = gameState.players[gameState.currentPlayerIndex];
  const isOnline = screen === 'playing_online';
  const isMyTurn = !isOnline || myPlayerIds.includes(currentPlayer?.id ?? '');
  const winner = gameState.winnerId
    ? gameState.players.find((p) => p.id === gameState.winnerId) ?? null
    : null;

  return (
    <div className={`game-shell ${boardTheme === 'scary' ? 'scary-vignette' : ''}`}>
      {viewMode === '3d' ? (
        <div ref={canvasHostRef} className="castle-canvas-host" />
      ) : (
        <Board2D gameState={gameState} theme={boardTheme} />
      )}

      <GameHUD
        gameState={gameState}
        viewMode={viewMode}
        boardTheme={boardTheme}
        muted={muted}
        ambienceOn={ambienceOn}
        isOnline={isOnline}
        isMyTurn={isMyTurn}
        roomCode={isOnline ? onlineRoom?.roomId ?? null : null}
        turnSecondsLeft={isOnline ? turnSecondsLeft : null}
        onToggleViewMode={handleToggleViewMode}
        onToggleBoardTheme={handleToggleBoardTheme}
        onToggleMute={handleToggleMute}
        onToggleAmbience={handleToggleAmbience}
        onRollDice={handleRollDice}
        onUseItem={handleUseItem}
        onCameraPreset={handleCameraPreset}
        onFocusCurrentPlayer={handleFocusCurrentPlayer}
        onRestartSetup={handleRestartToLobby}
      />

      <HauntedDiceOverlay
        dice={diceOverlay}
        callout={centerCallout}
        onDismissCallout={dismissCallout}
      />

      <TrapCutsceneOverlay
        cutscene={trapCutscene}
        onDismiss={dismissCutscene}
      />

      {winner && (
        <VictoryModal
          winner={winner}
          players={gameState.players}
          onPlayAgain={handlePlayAgain}
          onChangePlayers={handleRestartToLobby}
        />
      )}
    </div>
  );
}

export default App;
