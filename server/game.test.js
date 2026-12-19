import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { afterEach, beforeEach, test } from 'node:test';
import { Server } from 'socket.io';
import { io as createClient } from 'socket.io-client';
import {
  canHideAt,
  canMoveTo,
  getHouseExteriorPosition,
  getHouseInteriorPosition
} from './collision.js';
import { GameService } from './game.js';
import { HOUSE_LAYOUTS } from '../client/src/world-layout.js';

let server;
let ioServer;
let game;
let clients;
let baseUrl;
const states = new WeakMap();

beforeEach(async () => {
  server = createServer();
  ioServer = new Server(server, { cors: { origin: '*' } });
  game = new GameService(ioServer, { hideSeconds: 0.18, seekSeconds: 0.3 });
  clients = [];
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  for (const client of clients) client.disconnect();
  game.stop();
  await new Promise(resolve => ioServer.close(resolve));
});

async function connect() {
  const client = createClient(baseUrl, { transports: ['websocket'], reconnection: false });
  clients.push(client);
  client.on('room:state', state => states.set(client, state));
  await once(client, 'connect');
  return client;
}

function emitAck(client, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} acknowledgement timed out`)), 1500);
    const acknowledge = result => {
      clearTimeout(timer);
      resolve(result);
    };
    if (payload === undefined) client.emit(event, acknowledge);
    else client.emit(event, payload, acknowledge);
  });
}

async function waitForState(client, predicate, timeout = 2000) {
  const existing = states.get(client);
  if (existing && predicate(existing)) return existing;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.off('room:state', check);
      reject(new Error('Timed out waiting for room state'));
    }, timeout);
    function check(state) {
      if (!predicate(state)) return;
      clearTimeout(timer);
      client.off('room:state', check);
      resolve(state);
    }
    client.on('room:state', check);
  });
}

test('room creation and joining enforce the eight-player capacity', async () => {
  const host = await connect();
  const created = await emitAck(host, 'room:create', {
    name: 'Village Host',
    sessionId: 'session-host-000000000001'
  });
  assert.equal(created.ok, true);
  assert.match(created.code, /^[A-HJ-NP-Z2-9]{5}$/);

  for (let index = 1; index < 8; index++) {
    const client = await connect();
    const result = await emitAck(client, 'room:join', {
      code: created.code,
      name: `Player ${index}`,
      sessionId: `session-player-${String(index).padStart(12, '0')}`
    });
    assert.equal(result.ok, true);
  }

  const ninth = await connect();
  const rejected = await emitAck(ninth, 'room:join', {
    code: created.code,
    name: 'Too many',
    sessionId: 'session-player-999999999999'
  });
  assert.equal(rejected.ok, false);
  assert.match(rejected.error, /full/i);
  assert.equal(game.rooms.get(created.code).players.size, 8);
});

test('a disconnected player can reclaim the same identity during the reconnect grace period', async () => {
  const original = await connect();
  const created = await emitAck(original, 'room:create', {
    name: 'Returning Player',
    sessionId: 'session-reconnect-test-00001'
  });
  original.disconnect();
  await new Promise(resolve => setTimeout(resolve, 40));

  const replacement = await connect();
  const resumed = await emitAck(replacement, 'room:join', {
    code: created.code,
    name: 'Returning Player',
    sessionId: 'session-reconnect-test-00001'
  });

  assert.equal(resumed.ok, true);
  assert.equal(resumed.playerId, created.playerId);
  assert.equal(game.rooms.get(created.code).players.size, 1);
});

test('ready players start rounds, seekers stay still during hiding, and timers finish rounds', async () => {
  const host = await connect();
  const guest = await connect();
  const created = await emitAck(host, 'room:create', {
    name: 'Host',
    sessionId: 'session-host-round-000001'
  });
  const joined = await emitAck(guest, 'room:join', {
    code: created.code,
    name: 'Guest',
    sessionId: 'session-guest-round-00001'
  });

  host.emit('player:ready', true);
  guest.emit('player:ready', true);
  await waitForState(host, state =>
    state.roster.length === 2 && state.roster.every(player => player.ready)
  );
  host.emit('game:start');
  const hiding = await waitForState(host, state => state.phase === 'hiding');
  assert.equal(hiding.playerCount, 2);
  assert.equal(hiding.roster.filter(player => player.role === 'seeker').length, 1);

  const room = game.rooms.get(created.code);
  const seeker = [...room.players.values()].find(player => player.role === 'seeker');
  const hider = [...room.players.values()].find(player => player.role === 'hider');
  const seekerClient = seeker.id === created.playerId ? host : guest;
  const hiderClient = hider.id === joined.playerId ? guest : host;
  const seekerStart = { x: seeker.x, z: seeker.z };
  const hiderStartX = hider.x;

  seekerClient.emit('player:input', { x: 1, z: 0 });
  hiderClient.emit('player:input', { x: 1, z: 0 });
  await new Promise(resolve => setTimeout(resolve, 90));
  assert.deepEqual({ x: seeker.x, z: seeker.z }, seekerStart);
  assert.ok(hider.x > hiderStartX);

  const seeking = await waitForState(host, state => state.phase === 'seeking');
  assert.equal(seeking.phase, 'seeking');
  const synchronized = await waitForState(seekerClient, state =>
    state.players.some(candidate => candidate.id === hider.id && candidate.x > hiderStartX)
  );
  assert.ok(synchronized.players.some(candidate => candidate.id === hider.id));
  const ended = await waitForState(host, state => state.phase === 'ended');
  assert.equal(ended.winner, 'hiders');

  host.emit('game:restart');
  const waiting = await waitForState(host, state => state.phase === 'waiting');
  assert.ok(waiting.roster.every(player => player.ready));
  host.emit('game:start');
  const nextRound = await waitForState(host, state => state.phase === 'hiding' && state.round === 2);
  assert.equal(nextRound.round, 2);
});

test('house entry, hiding, movement, and exit are validated by the server', async () => {
  const client = await connect();
  const created = await emitAck(client, 'room:create', {
    name: 'Explorer',
    sessionId: 'session-house-check-000001'
  });
  const room = game.rooms.get(created.code);
  const player = room.players.get(created.playerId);
  const house = HOUSE_LAYOUTS[0];
  player.x = house.x;
  player.z = house.z + house.depth / 2 + 1.5;

  const denied = await emitAck(client, 'house:enter', { houseId: 0 });
  assert.equal(denied.ok, true);
  assert.equal(player.houseId, 0);
  assert.ok(canHideAt(player.x, player.z, player.houseId));
  assert.equal(canMoveTo(player.x, player.z, player.houseId), true);

  const exit = await emitAck(client, 'house:exit');
  assert.equal(exit.ok, true);
  assert.equal(player.houseId, null);
  assert.ok(Math.hypot(player.x - house.x, player.z - house.z) > 3);

  room.phase = 'seeking';
  room.deadline = Date.now() + 10_000;
  player.x = 0;
  player.z = 0;
  client.emit('player:hide', true);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(player.hidden, false);

  const farEntry = await emitAck(client, 'house:enter', { houseId: 1 });
  assert.equal(farEntry.ok, false);
  assert.equal(getHouseInteriorPosition(0).z, HOUSE_LAYOUTS[0].z + HOUSE_LAYOUTS[0].depth / 2 - 1.3);
  assert.equal(getHouseExteriorPosition(0).z, HOUSE_LAYOUTS[0].z + HOUSE_LAYOUTS[0].depth / 2 + 1.8);
});

test('tagging only succeeds for the seeker and ends the round after the last hider', async () => {
  const seekerClient = await connect();
  const hiderClient = await connect();
  const created = await emitAck(seekerClient, 'room:create', {
    name: 'Seeker',
    sessionId: 'session-seeker-tag-000001'
  });
  const joined = await emitAck(hiderClient, 'room:join', {
    code: created.code,
    name: 'Hider',
    sessionId: 'session-hider-tag-000001'
  });
  const room = game.rooms.get(created.code);
  const seeker = room.players.get(created.playerId);
  const hider = room.players.get(joined.playerId);
  seeker.role = 'seeker';
  hider.role = 'hider';
  seeker.x = 0;
  seeker.z = 0;
  hider.x = 1;
  hider.z = 0;
  hider.hidden = true;
  room.phase = 'seeking';
  room.deadline = Date.now() + 10_000;
  const seekerView = game.snapshot(room, seeker);
  assert.equal(seekerView.players.some(player => player.id === hider.id), false);
  assert.equal(seekerView.roster.some(player => player.id === hider.id && 'x' in player), false);

  hiderClient.emit('player:tag', hider.id);
  assert.equal(hider.alive, true);
  seekerClient.emit('player:tag', null);
  const ended = await waitForState(seekerClient, state => state.phase === 'ended');
  assert.equal(hider.alive, false);
  assert.equal(seeker.score, 1);
  assert.equal(ended.winner, 'seekers');
});

test('shared collision bounds prevent leaving the village or walking through house walls', () => {
  const house = HOUSE_LAYOUTS[0];
  assert.equal(canMoveTo(59.1, 0), false);
  assert.equal(canMoveTo(house.x, house.z), false);
  assert.equal(canMoveTo(0, 0), true);
  assert.equal(canMoveTo(0, 0, 999), false);
});
