import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import {
  AddLocalPlayerPayload,
  CreateRoomPayload,
  JoinRoomPayload,
  UpdateProfilePayload,
} from '../src/game/networkTypes.js';
import { MagicItemType } from '../src/game/types.js';
import { RoomManager } from './roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const roomManager = new RoomManager(io);

// Health endpoint for Docker / Portainer healthcheck
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ghost-castle-3d',
    activeRooms: roomManager.getSessionSummaries().length,
  });
});

// Serve built Vite static frontend in production / Docker
const distPath = path.resolve(__dirname, '../../dist');
app.use(express.static(distPath));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/socket.io') || req.path.startsWith('/api')) {
    return next();
  }
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) {
      res.status(404).send('Run `npm run build` to generate the frontend bundle.');
    }
  });
});

io.on('connection', (socket) => {
  // Send live sessions list immediately upon connecting
  socket.emit('lobby:sessions', roomManager.getSessionSummaries());

  socket.on('lobby:list', () => {
    socket.emit('lobby:sessions', roomManager.getSessionSummaries());
  });

  socket.on(
    'room:create',
    (
      payload: CreateRoomPayload,
      cb?: (res: { ok: boolean; snapshot?: unknown; playerId?: string }) => void
    ) => {
      const { snapshot, playerId } = roomManager.createRoom(socket.id, payload);
      socket.join(snapshot.roomId);
      cb?.({ ok: true, snapshot, playerId });
    }
  );

  socket.on(
    'room:join',
    (
      payload: JoinRoomPayload,
      cb?: (res: { ok: boolean; snapshot?: unknown; playerId?: string; error?: string }) => void
    ) => {
      const res = roomManager.joinRoom(socket.id, payload);
      if (res.ok) {
        socket.join(res.snapshot.roomId);
        cb?.({ ok: true, snapshot: res.snapshot, playerId: res.playerId });
      } else {
        cb?.({ ok: false, error: res.error });
      }
    }
  );

  socket.on('room:update_profile', (payload: UpdateProfilePayload) => {
    roomManager.updateProfile(socket.id, payload);
  });

  socket.on(
    'room:add_local_player',
    (
      payload: AddLocalPlayerPayload,
      cb?: (res: { ok: boolean; snapshot?: unknown; playerId?: string; myPlayerIds?: string[]; error?: string }) => void
    ) => {
      const res = roomManager.addLocalPlayer(socket.id, payload);
      if (res.ok) {
        cb?.({ ok: true, snapshot: res.snapshot, playerId: res.playerId, myPlayerIds: res.myPlayerIds });
      } else {
        cb?.({ ok: false, error: res.error });
      }
    }
  );

  socket.on(
    'room:remove_local_player',
    (
      payload: { playerId: string },
      cb?: (res: { ok: boolean; myPlayerIds?: string[] }) => void
    ) => {
      const res = roomManager.removeLocalPlayer(socket.id, payload.playerId);
      cb?.(res);
    }
  );

  socket.on('room:start', (cb?: (res: { ok: boolean; error?: string }) => void) => {
    const res = roomManager.startGame(socket.id);
    cb?.(res);
  });

  socket.on('room:play_again', () => {
    roomManager.playAgain(socket.id);
  });

  socket.on('room:roll_dice', () => {
    roomManager.handleRollDice(socket.id);
  });

  socket.on('room:use_item', (payload: { itemId: MagicItemType }) => {
    roomManager.handleUseItem(socket.id, payload.itemId);
  });

  socket.on('room:leave', () => {
    const prevRoom = roomManager.leaveCurrentRoom(socket.id);
    if (prevRoom) {
      socket.leave(prevRoom);
    }
  });

  socket.on('disconnect', () => {
    roomManager.leaveCurrentRoom(socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`👻 Ghost Castle 3D server running on http://0.0.0.0:${PORT}`);
});
