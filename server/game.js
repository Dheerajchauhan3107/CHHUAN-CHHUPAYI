import { randomInt, randomUUID } from 'node:crypto';
import {
  canHideAt,
  canMoveTo,
  constrainToHouse,
  getHouseExteriorPosition,
  getHouseInteriorPosition,
  isNearHouseDoor
} from './collision.js';

const MAX_PLAYERS = 8;
const ROOM_CODE_LENGTH = 5;
const DISCONNECT_GRACE_MS = 60_000;
const COLORS = [
  '#ff6464', '#64a5ff', '#ffcf64', '#bd83ff',
  '#64e5a2', '#ff87c7', '#70e0e0', '#f3f3f3'
];
const SPAWNS = [
  [-2, 0], [2, 0], [0, -2], [0, 2],
  [-3, -2], [3, 2], [-2, 3], [2, -3]
];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function cleanName(value) {
  return String(value || 'Player')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 18) || 'Player';
}

function cleanSessionId(value) {
  return typeof value === 'string' &&
    /^[a-zA-Z0-9-]{16,80}$/.test(value)
    ? value
    : randomUUID();
}

export class GameService {
  constructor(io, { hideSeconds = 30, seekSeconds = 180, now = Date.now } = {}) {
    this.io = io;
    this.rooms = new Map();
    this.hideSeconds = hideSeconds;
    this.seekSeconds = seekSeconds;
    this.now = now;
    this.lastTick = now();
    this.lastBroadcast = 0;
    this.handleConnection = this.handleConnection.bind(this);
    this.io.on('connection', this.handleConnection);
    this.timer = setInterval(() => this.tick(), 1000 / 30);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
  }

  handleConnection(socket) {
    socket.on('room:create', (payload, callback) =>
      this.createRoom(socket, payload, callback));
    socket.on('room:join', (payload, callback) =>
      this.joinRoom(socket, payload, callback));
    socket.on('room:leave', () => this.leaveRoom(socket));
    socket.on('player:ready', value => this.setReady(socket, value));
    socket.on('game:start', () => this.startGame(socket));
    socket.on('game:restart', () => this.restartGame(socket));
    socket.on('player:input', input => this.setInput(socket, input));
    socket.on('house:enter', (payload, callback) =>
      this.enterHouse(socket, payload, callback));
    socket.on('house:exit', callback => this.exitHouse(socket, callback));
    socket.on('player:hide', value => this.setHidden(socket, value));
    socket.on('player:tag', targetId => this.tagPlayer(socket, targetId));
    socket.on('disconnect', () => this.disconnectPlayer(socket));
  }

  createRoom(socket, payload = {}, callback) {
    payload = asRecord(payload);
    if (socket.data.playerId) return this.reply(callback, false, 'Leave your current room first.');

    let code = this.makeRoomCode();
    while (this.rooms.has(code)) code = this.makeRoomCode();

    const room = {
      code,
      hostId: null,
      players: new Map(),
      phase: 'waiting',
      winner: null,
      round: 0,
      deadline: 0,
      createdAt: this.now()
    };
    this.rooms.set(code, room);

    const result = this.addPlayer(socket, room, payload);
    if (!result.ok) {
      this.rooms.delete(code);
      return this.reply(callback, false, result.error);
    }
    room.hostId = result.player.id;
    this.reply(callback, true, { ...this.snapshot(room, result.player), sessionId: result.player.sessionId });
    this.broadcast(room);
  }

  joinRoom(socket, payload = {}, callback) {
    payload = asRecord(payload);
    if (socket.data.playerId) return this.reply(callback, false, 'Leave your current room first.');
    const code = String(payload.code || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return this.reply(callback, false, 'Room not found.');

    const sessionId = cleanSessionId(payload.sessionId);
    const returning = [...room.players.values()].find(player =>
      player.sessionId === sessionId &&
      !player.connected &&
      player.disconnectedAt + DISCONNECT_GRACE_MS > this.now()
    );

    if (returning) {
      returning.socketId = socket.id;
      returning.connected = true;
      returning.disconnectedAt = 0;
      returning.input = { x: 0, z: 0, sprint: false };
      socket.data.playerId = returning.id;
      socket.data.roomCode = room.code;
      socket.join(room.code);
      this.reply(callback, true, { ...this.snapshot(room, returning), sessionId: returning.sessionId });
      this.broadcast(room);
      return;
    }

    const result = this.addPlayer(socket, room, payload);
    if (!result.ok) return this.reply(callback, false, result.error);
    this.reply(callback, true, { ...this.snapshot(room, result.player), sessionId: result.player.sessionId });
    this.broadcast(room);
  }

  addPlayer(socket, room, payload = {}) {
    payload = asRecord(payload);
    const connectedCount = [...room.players.values()].filter(player => player.connected).length;
    if (connectedCount >= MAX_PLAYERS) return { ok: false, error: 'This room is full (8 players maximum).' };
    if (room.phase !== 'waiting') return { ok: false, error: 'This round has already started.' };

    const id = randomUUID();
    const sessionId = cleanSessionId(payload.sessionId);
    const spawn = SPAWNS[room.players.size % SPAWNS.length];
    const player = {
      id,
      sessionId,
      socketId: socket.id,
      name: cleanName(payload.name),
      color: COLORS.includes(payload.color)
        ? payload.color
        : COLORS[room.players.size % COLORS.length],
      x: spawn[0],
      z: spawn[1],
      y: 0,
      verticalVelocity: 0,
      yaw: 0,
      input: { x: 0, z: 0, sprint: false },
      ready: false,
      role: 'hider',
      alive: true,
      hidden: false,
      houseId: null,
      score: 0,
      connected: true,
      disconnectedAt: 0,
      lastInputAt: 0
    };

    room.players.set(id, player);
    socket.data.playerId = id;
    socket.data.roomCode = room.code;
    socket.join(room.code);
    if (!room.hostId) room.hostId = id;
    return { ok: true, player };
  }

  setReady(socket, value) {
    const { room, player } = this.getPlayer(socket);
    if (!room || !player || room.phase !== 'waiting') return;
    player.ready = Boolean(value);
    this.broadcast(room);
  }

  startGame(socket) {
    const { room, player } = this.getPlayer(socket);
    if (!room || !player) return;
    if (room.hostId !== player.id) return this.notify(socket, 'Only the room host can start the game.');
    if (room.phase !== 'waiting') return;
    const connectedPlayers = [...room.players.values()].filter(candidate => candidate.connected);
    if (connectedPlayers.length < 2) return this.notify(socket, 'At least 2 players are needed.');
    if (connectedPlayers.some(candidate => !candidate.ready)) {
      return this.notify(socket, 'Everyone must be connected and ready.');
    }
    this.beginRound(room);
  }

  beginRound(room) {
    const connected = [...room.players.values()].filter(player => player.connected);
    if (connected.length < 2) {
      room.phase = 'waiting';
      room.deadline = 0;
      this.broadcast(room);
      return;
    }
    room.round++;
    room.winner = null;
    const seekerIndex = randomInt(connected.length);

    connected.forEach((player, index) => {
      const spawn = SPAWNS[index % SPAWNS.length];
      player.role = index === seekerIndex ? 'seeker' : 'hider';
      player.alive = true;
      player.hidden = false;
      player.houseId = null;
      player.x = spawn[0];
      player.z = spawn[1];
      player.y = 0;
      player.verticalVelocity = 0;
      player.input = { x: 0, z: 0, sprint: false };
      player.ready = false;
    });

    room.phase = 'hiding';
    room.deadline = this.now() + this.hideSeconds * 1000;
    this.broadcast(room);
  }

  restartGame(socket) {
    const { room, player } = this.getPlayer(socket);
    if (!room || !player || room.phase !== 'ended') return;
    if (room.hostId !== player.id) return this.notify(socket, 'Only the room host can restart.');
    room.phase = 'waiting';
    room.winner = null;
    room.deadline = 0;
    for (const candidate of room.players.values()) {
      candidate.ready = candidate.connected;
      candidate.input = { x: 0, z: 0, sprint: false };
      candidate.houseId = null;
      candidate.hidden = false;
    }
    this.broadcast(room);
  }

  setInput(socket, payload = {}) {
    payload = asRecord(payload);
    const { room, player } = this.getPlayer(socket);
    if (!room || !player || !player.alive || room.phase === 'waiting' || room.phase === 'ended') return;
    const now = this.now();
    if (now - player.lastInputAt < 12) return;
    player.lastInputAt = now;

    let x = Number(payload.x);
    let z = Number(payload.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    x = Math.max(-1, Math.min(1, x));
    z = Math.max(-1, Math.min(1, z));
    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }

    if (player.role === 'seeker' && room.phase === 'hiding') {
      player.input = { x: 0, z: 0, sprint: false };
      return;
    }
    player.input = { x, z, sprint: Boolean(payload.sprint) };
    if (payload.jump && player.y === 0) player.verticalVelocity = 6.2;
  }

  enterHouse(socket, payload = {}, callback) {
    payload = asRecord(payload);
    const { room, player } = this.getPlayer(socket);
    const houseId = Number(payload.houseId);
    if (!room || !player || !Number.isInteger(houseId) || player.houseId !== null) {
      return this.reply(callback, false, 'You cannot enter that house.');
    }
    if (!isNearHouseDoor(player.x, player.z, houseId)) {
      return this.reply(callback, false, 'Move closer to the doorway.');
    }
    const position = getHouseInteriorPosition(houseId);
    if (!position) return this.reply(callback, false, 'That house is unavailable.');
    player.x = position.x;
    player.z = position.z;
    player.y = 0;
    player.verticalVelocity = 0;
    player.houseId = houseId;
    player.hidden = false;
    player.input = { x: 0, z: 0, sprint: false };
    this.reply(callback, true, { position, houseId });
    this.broadcast(room);
  }

  exitHouse(socket, callback) {
    const { room, player } = this.getPlayer(socket);
    if (!room || !player || !Number.isInteger(player.houseId)) {
      return this.reply(callback, false, 'You are not inside a house.');
    }
    const position = getHouseExteriorPosition(player.houseId);
    if (!position) return this.reply(callback, false, 'The exit is unavailable.');
    player.x = position.x;
    player.z = position.z;
    player.y = 0;
    player.verticalVelocity = 0;
    player.houseId = null;
    player.hidden = false;
    player.input = { x: 0, z: 0, sprint: false };
    this.reply(callback, true, { position, houseId: null });
    this.broadcast(room);
  }

  setHidden(socket, value) {
    const { room, player } = this.getPlayer(socket);
    if (!room || !player || player.role !== 'hider' || !player.alive) return;
    if (!['hiding', 'seeking'].includes(room.phase)) return;
    const hidden = Boolean(value);
    if (hidden && !canHideAt(player.x, player.z, player.houseId)) {
      return this.notify(socket, 'Find a bush or enter a house to hide.');
    }
    player.hidden = hidden;
    this.broadcast(room);
  }

  tagPlayer(socket, targetId) {
    const { room, player: seeker } = this.getPlayer(socket);
    const target = targetId
      ? room?.players.get(String(targetId))
      : [...(room?.players.values() || [])]
        .filter(candidate =>
          candidate.connected &&
          candidate.role === 'hider' &&
          candidate.alive &&
          candidate.houseId === seeker?.houseId
        )
        .sort((left, right) =>
          Math.hypot(seeker.x - left.x, seeker.z - left.z) -
          Math.hypot(seeker.x - right.x, seeker.z - right.z)
        )[0];
    if (
      !room ||
      !seeker ||
      room.phase !== 'seeking' ||
      seeker.role !== 'seeker' ||
      !seeker.alive ||
      !target ||
      target.role !== 'hider' ||
      !target.alive
    ) {
      return;
    }
    if (!target) return this.notify(socket, 'No hiders are within tagging distance.');
    if (
      seeker.houseId !== target.houseId ||
      Math.hypot(seeker.x - target.x, seeker.z - target.z) > 2.5
    ) {
      return this.notify(socket, 'Get closer to tag that player.');
    }

    target.alive = false;
    target.hidden = false;
    target.input = { x: 0, z: 0, sprint: false };
    seeker.score++;
    this.io.to(room.code).emit('player:tagged', {
      id: target.id,
      name: target.name,
      by: seeker.name
    });

    if (![...room.players.values()].some(candidate => candidate.role === 'hider' && candidate.alive)) {
      this.endRound(room, 'seekers');
    } else {
      this.broadcast(room);
    }
  }

  leaveRoom(socket) {
    const { room, player } = this.getPlayer(socket);
    if (!room || !player) return;
    room.players.delete(player.id);
    socket.leave(room.code);
    socket.data.playerId = null;
    socket.data.roomCode = null;
    this.reassignHost(room);
    if (room.players.size === 0) this.rooms.delete(room.code);
    else this.broadcast(room);
  }

  disconnectPlayer(socket) {
    const { room, player } = this.getPlayer(socket);
    if (!room || !player) return;
    player.connected = false;
    player.disconnectedAt = this.now();
    player.input = { x: 0, z: 0, sprint: false };
    player.ready = false;
    this.reassignHost(room);
    this.broadcast(room);
  }

  tick() {
    const now = this.now();
    const delta = Math.min((now - this.lastTick) / 1000, 0.05);
    this.lastTick = now;

    for (const room of this.rooms.values()) {
      let changed = false;
      for (const [id, player] of room.players) {
        if (!player.connected && now - player.disconnectedAt >= DISCONNECT_GRACE_MS) {
          room.players.delete(id);
          changed = true;
          continue;
        }
        if (!player.connected || !player.alive) continue;
        if (player.role === 'seeker' && room.phase === 'hiding') continue;

        if (player.verticalVelocity !== 0 || player.y > 0) {
          player.verticalVelocity -= 18 * delta;
          player.y = Math.max(0, player.y + player.verticalVelocity * delta);
          if (player.y === 0) player.verticalVelocity = 0;
          changed = true;
        }

        const speed = player.input.sprint ? 7.5 : 5;
        const nextX = player.x + player.input.x * speed * delta;
        const nextZ = player.z + player.input.z * speed * delta;
        if (player.houseId !== null) {
          const constrained = constrainToHouse(nextX, nextZ, player.houseId);
          if (constrained) {
            player.x = constrained.x;
            player.z = constrained.z;
            changed ||= Math.abs(player.input.x) + Math.abs(player.input.z) > 0;
          }
        } else {
          if (canMoveTo(nextX, player.z)) {
            player.x = nextX;
            changed ||= player.input.x !== 0;
          }
          if (canMoveTo(player.x, nextZ)) {
            player.z = nextZ;
            changed ||= player.input.z !== 0;
          }
        }
      }

      if (room.phase === 'hiding' && now >= room.deadline) {
        room.phase = 'seeking';
        room.deadline = now + this.seekSeconds * 1000;
        changed = true;
      } else if (room.phase === 'seeking' && now >= room.deadline) {
        this.endRound(room, 'hiders');
        continue;
      }

      if (changed || now - this.lastBroadcast >= 50) this.broadcast(room);
    }
    this.lastBroadcast = now;
  }

  endRound(room, winner) {
    room.phase = 'ended';
    room.winner = winner;
    room.deadline = 0;
    for (const player of room.players.values()) {
      player.input = { x: 0, z: 0, sprint: false };
      if (winner === 'hiders' && player.role === 'hider' && player.alive) player.score++;
    }
    this.broadcast(room);
  }

  getPlayer(socket) {
    const room = this.rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.data.playerId);
    if (!player || player.socketId !== socket.id) return { room: null, player: null };
    return { room, player };
  }

  reassignHost(room) {
    if (room.hostId && room.players.get(room.hostId)?.connected) return;
    room.hostId = [...room.players.values()].find(player => player.connected)?.id || null;
  }

  snapshot(room, recipient = null) {
    const hiddenIsPrivate = room.phase === 'seeking' && recipient?.role === 'seeker';
    const players = [...room.players.values()];
    const visiblePlayers = players
      .filter(player => player.connected)
      .filter(player => !(hiddenIsPrivate && player.role === 'hider' && player.hidden));
    return {
      code: room.code,
      playerId: recipient?.id ?? null,
      hostId: room.hostId,
      phase: room.phase,
      winner: room.winner,
      round: room.round,
      timeLeft: room.deadline ? Math.max(0, Math.ceil((room.deadline - this.now()) / 1000)) : 0,
      playerCount: players.filter(player => player.connected).length,
      players: visiblePlayers.map(player => ({
        id: player.id,
        name: player.name,
        color: player.color,
        x: player.x,
        z: player.z,
        y: player.y,
        yaw: player.yaw,
        role: player.role,
        ready: player.ready,
        alive: player.alive,
        hidden: player.hidden,
        houseId: player.houseId,
        connected: player.connected,
        score: player.score
      })),
      roster: players.map(player => ({
        id: player.id,
        name: player.name,
        color: player.color,
        role: player.role,
        ready: player.ready,
        alive: player.alive,
        connected: player.connected,
        score: player.score
      }))
    };
  }

  broadcast(room) {
    for (const player of room.players.values()) {
      if (!player.connected) continue;
      const socket = this.io.sockets.sockets.get(player.socketId);
      socket?.emit('room:state', this.snapshot(room, player));
    }
  }

  notify(socket, message) {
    socket.emit('game:notice', message);
  }

  reply(callback, ok, result) {
    if (typeof callback === 'function') callback(ok ? { ok: true, ...result } : { ok: false, error: result });
  }

  makeRoomCode() {
    return Array.from({ length: ROOM_CODE_LENGTH }, () =>
      CODE_CHARS[randomInt(CODE_CHARS.length)]
    ).join('');
  }
}

function asRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
