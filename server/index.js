import http from 'node:http';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import { ALLOWED_EMOTES, ALLOWED_PHRASES } from './platform/constants.js';
import { CARD_DEFS, REQUESTABLE_CARD_TYPES } from './games/bombCat/cards.js';
import { midnightCatalog } from './games/midnightTestimony/cards.js';
import { catalog as kingdomsCatalog } from './games/threeKingdoms/catalog.js';
import { GameManager, createDefaultRegistry } from './gameEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

function getLocalLanUrls(port) {
  const urls = [];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    for (const info of entries || []) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}

export function createGameServer(options = {}) {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  const rawCorsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '';
  const ioOptions = {};
  if (rawCorsOrigin) {
    ioOptions.cors = {
      origin: rawCorsOrigin
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    };
  }
  const io = new Server(httpServer, ioOptions);

  // A socket id changes on refresh. Use a session-only browser identifier
  // instead of treating every player on a shared network as the same person.
  io.engine.on('initial_headers', (headers, request) => {
    const existing = /(?:^|;\s*)party_session=([0-9a-f-]{36})(?:;|$)/.exec(request.headers.cookie || '');
    request.partySession = existing?.[1] ?? randomUUID();
    if (!existing) {
      const secure = request.socket.encrypted || request.headers['x-forwarded-proto'] === 'https';
      headers['Set-Cookie'] = 'party_session=' + request.partySession +
        '; Path=/socket.io/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
    }
  });

  const registry = options.registry || createDefaultRegistry(options);

  app.use(express.static(PUBLIC_DIR));

  const healthHandler = (_req, res) => {
    res.status(200).json({
      ok: true,
      status: 'ok',
      uptimeSec: Math.floor(process.uptime()),
      rooms: manager.rooms.size,
      games: registry.listPublicGames().map((g) => g.id)
    });
  };
  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  // Platform game catalog endpoint
  app.get('/api/games', (_req, res) => {
    res.json({
      games: registry.listPublicGames(),
      emotes: ALLOWED_EMOTES,
      phrases: ALLOWED_PHRASES
    });
  });

  app.get('/api/three-kingdoms', (_req, res) => res.json(kingdomsCatalog));
  app.get('/api/midnight', (_req, res) => res.json(midnightCatalog));

  // Backward-compatible Bomb Cat card metadata endpoint
  app.get('/api/cards', (_req, res) => {
    res.json({
      cards: CARD_DEFS,
      requestableTypes: REQUESTABLE_CARD_TYPES,
      phrases: ALLOWED_PHRASES.slice(0, 4)
    });
  });

  // Scannable SVG QR code for any room invite link
  app.get('/api/qr', async (req, res) => {
    try {
      const code = String(req.query.code || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        res.status(400).send('Invalid room code');
        return;
      }

      const publicBase = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
      const hostHeader = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
      let inviteBase = publicBase || (hostHeader ? `${proto}://${hostHeader}` : '');

      if (!publicBase && (!hostHeader || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader))) {
        const addr = httpServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : Number(process.env.PORT || 3000);
        const lanUrls = getLocalLanUrls(port);
        if (lanUrls.length > 0) {
          inviteBase = lanUrls[0];
        } else if (!inviteBase) {
          inviteBase = `http://127.0.0.1:${port}`;
        }
      }

      const targetUrl = `${inviteBase}/?room=${code}`;
      const svg = await QRCode.toString(targetUrl, {
        type: 'svg',
        margin: 1,
        width: 150,
        color: {
          dark: '#1f1712',
          light: '#faf4e6'
        }
      });

      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Invite-Url', targetUrl);
      res.send(svg);
    } catch (_) {
      res.status(500).send('QR generation failed');
    }
  });

  const broadcastRoom = (room) => {
    for (const p of room.players) {
      if (p.connected && p.socketId) {
        io.to(p.socketId).emit('room_state', manager.getViewForPlayer(room, p.id));
      }
    }
  };

  const sendPrivateEvent = (playerId, eventName, payload) => {
    for (const room of manager.rooms.values()) {
      const target = room.players.find((p) => p.id === playerId);
      if (target && target.connected && target.socketId) {
        io.to(target.socketId).emit(eventName, payload);
        return;
      }
    }
  };

  const sendRoomEvent = (room, eventName, payload) => {
    for (const p of room.players) {
      if (p.connected && p.socketId) {
        io.to(p.socketId).emit(eventName, payload);
      }
    }
  };

  const manager = new GameManager({
    registry,
    nopeWindowMs: options.nopeWindowMs ?? Number(process.env.NOPE_WINDOW_MS || 5000),
    defuseTimeoutMs: options.defuseTimeoutMs ?? Number(process.env.DEFUSE_TIMEOUT_MS || 20000),
    disconnectTimeoutMs: options.disconnectTimeoutMs ?? Number(process.env.DISCONNECT_TIMEOUT_MS || 60000),
    turnTimeoutMs:
      options.turnTimeoutMs ??
      options.disconnectTimeoutMs ??
      Number(process.env.TURN_TIMEOUT_MS || process.env.DISCONNECT_TIMEOUT_MS || 60000),
    botDelayMs: options.botDelayMs ?? Number(process.env.BOT_DELAY_MS || 950),
    expansionEnabled: options.expansionEnabled,
    fastMode: options.fastMode,
    shieldWindowMs: options.shieldWindowMs ?? 5000,
    emptyRoomTtlMs: options.emptyRoomTtlMs ?? Number(process.env.EMPTY_ROOM_TTL_MS || 30 * 60 * 1000),
    finishedRoomTtlMs: options.finishedRoomTtlMs ?? Number(process.env.FINISHED_ROOM_TTL_MS || 60 * 60 * 1000),
    idleLobbyTtlMs: options.idleLobbyTtlMs ?? Number(process.env.IDLE_LOBBY_TTL_MS || 4 * 60 * 60 * 1000),
    avalonProposeMs: options.avalonProposeMs ?? Number(process.env.AVALON_PROPOSE_MS || 90000),
    avalonVoteMs: options.avalonVoteMs ?? Number(process.env.AVALON_VOTE_MS || 30000),
    avalonQuestMs: options.avalonQuestMs ?? Number(process.env.AVALON_QUEST_MS || 30000),
    rng: options.rng ?? Math.random,
    onBroadcast: broadcastRoom,
    onPrivateEvent: sendPrivateEvent,
    onRoomEvent: sendRoomEvent
  });

  const safeHandler = (fn) => (payload, ack) => {
    if (typeof payload === 'function') { ack = payload; payload = {}; }
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const result = fn(payload || {});
      reply({ ok: true, ...(result || {}) });
    } catch (err) {
      reply({ ok: false, error: err?.message || '操作失败，请重试' });
    }
  };

  const gcIntervalMs = options.roomGcIntervalMs ?? Number(process.env.ROOM_GC_INTERVAL_MS || 5 * 60 * 1000);
  const gcTimer = setInterval(() => {
    manager.sweepStaleRooms();
  }, gcIntervalMs);
  if (typeof gcTimer.unref === 'function') gcTimer.unref();

  let isClosing = false;

  io.on('connection', (socket) => {
    // ===== SHARED PLATFORM EVENTS =====
    socket.on(
      'create_room',
      safeHandler(({ nickname, gameType }) => {
        const { room, player } = manager.createRoom(
          socket.id,
          nickname,
          gameType || 'bomb_cat',
          socket.request.partySession
        );
        return {
          roomCode: room.code,
          gameType: room.gameType,
          playerId: player.id,
          token: player.token,
          nickname: player.nickname
        };
      })
    );

    socket.on(
      'join_room',
      safeHandler(({ roomCode, nickname, token }) => {
        const { room, player, reconnected } = manager.joinRoom(
          socket.id,
          roomCode,
          nickname,
          token,
          socket.request.partySession
        );
        return {
          roomCode: room.code,
          gameType: room.gameType,
          playerId: player.id,
          token: player.token,
          nickname: player.nickname,
          reconnected
        };
      })
    );

    socket.on(
      'add_bot',
      safeHandler(() => {
        const bot = manager.addBot(socket.id);
        return { botId: bot.id, nickname: bot.nickname };
      })
    );

    socket.on(
      'remove_bot',
      safeHandler(({ targetPlayerId }) => {
        manager.removeBot(socket.id, targetPlayerId);
      })
    );

    socket.on(
      'update_settings',
      safeHandler((payload) => {
        const settings = manager.updateSettings(socket.id, payload);
        return { settings };
      })
    );

    socket.on(
      'leave_room',
      safeHandler(() => {
        manager.leaveRoom(socket.id);
      })
    );

    socket.on(
      'start_game',
      safeHandler(() => {
        manager.startGame(socket.id, { isRematch: false });
      })
    );

    socket.on(
      'rematch',
      safeHandler(() => {
        manager.startGame(socket.id, { isRematch: true });
      })
    );

    socket.on(
      'return_to_lobby',
      safeHandler(() => {
        manager.returnToLobby(socket.id);
      })
    );

    socket.on(
      'kick_player',
      safeHandler(({ targetPlayerId }) => {
        manager.kickPlayer(socket.id, targetPlayerId);
      })
    );

    socket.on(
      'send_emote',
      safeHandler(({ emoji }) => {
        manager.sendEmote(socket.id, emoji);
      })
    );

    // No free-form chat transport exists. Reject attempted sends with an
    // explicit acknowledgement and never forward the supplied text.
    for (const event of ['send_chat', 'chat_message', 'chat']) {
      socket.on(event, safeHandler(() => {
        throw new Error('未开放自由聊天');
      }));
    }

    // ===== UNIFIED GENERIC GAME ACTION ROUTER =====
    socket.on(
      'game_action',
      safeHandler(({ action, ...rest }) => {
        return manager.dispatchGameAction(socket.id, action, rest);
      })
    );

    socket.on('flipCard', safeHandler((payload) =>
      manager.dispatchGameAction(socket.id, 'flipCard', payload)
    ));
    socket.on('slapBell', safeHandler((payload) =>
      manager.dispatchGameAction(socket.id, 'slapBell', payload)
    ));

    // ===== LEGACY BOMB CAT EVENT ALIASES (100% BACKWARD COMPATIBLE) =====
    socket.on(
      'play_cards',
      safeHandler((payload) => {
        manager.dispatchGameAction(socket.id, 'play_cards', payload);
      })
    );
    socket.on(
      'play_nope',
      safeHandler((payload) => {
        manager.dispatchGameAction(socket.id, 'play_nope', payload);
      })
    );
    socket.on(
      'give_favor_card',
      safeHandler((payload) => {
        manager.dispatchGameAction(socket.id, 'give_favor_card', payload);
      })
    );
    socket.on(
      'draw_card',
      safeHandler(() => {
        manager.dispatchGameAction(socket.id, 'draw_card', {});
      })
    );
    socket.on(
      'defuse_bomb',
      safeHandler((payload) => {
        manager.dispatchGameAction(socket.id, 'defuse_bomb', payload);
      })
    );
    socket.on(
      'debug_action',
      safeHandler((payload) => {
        manager.dispatchGameAction(socket.id, 'debug_action', payload);
      })
    );
    socket.on(
      'respond_shield',
      safeHandler((payload) => {
        manager.dispatchGameAction(socket.id, 'respond_shield', payload);
      })
    );
    socket.on(
      'resolve_clover',
      safeHandler((payload) => {
        manager.dispatchGameAction(socket.id, 'resolve_clover', payload);
      })
    );

    socket.on('disconnect', () => {
      if (!isClosing) {
        manager.handleDisconnect(socket.id);
      }
    });
  });

  const close = async () => {
    isClosing = true;
    clearInterval(gcTimer);
    for (const room of manager.rooms.values()) {
      manager.clearAllTimers(room);
    }
    io.disconnectSockets(true);
    await new Promise((resolve) => io.close(resolve));
    if (httpServer.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    for (const room of manager.rooms.values()) {
      manager.clearAllTimers(room);
    }
  };

  return { app, httpServer, io, manager, registry, close };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const { httpServer, close } = createGameServer();
  httpServer.listen(port, host, () => {
    console.log(`\n🎮 「桌游小游戏平台」服务器已启动！`);
    console.log(`   监听地址: http://${host}:${port} (健康检查: /health)`);
    console.log(`   本机访问: http://localhost:${port}`);
    const lanUrls = getLocalLanUrls(port);
    if (lanUrls.length > 0) {
      console.log(`   局域网手机/电脑访问: ${lanUrls.join(' , ')}`);
    }
    console.log(`   按 Ctrl+C 停止服务\n`);
  });

  const shutdown = (signal) => {
    console.log(`\n收到 ${signal}，正在安全关闭服务器...`);
    close().finally(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
