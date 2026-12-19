
import { createServer } from 'node:http';
import { Server } from 'socket.io';

const httpServer = createServer();

const io = new Server(httpServer, {
  cors: {
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST']
  }
});

const PORT = 3001;
const MAX_PLAYERS = 8;
const SPEED = 5;

const players = new Map();

const colors = [
  '#ff6464',
  '#64a5ff',
  '#ffcf64',
  '#bd83ff',
  '#64e5a2',
  '#ff87c7',
  '#70e0e0',
  '#f3f3f3'
];

io.on('connection', (socket) => {
  if (players.size >= MAX_PLAYERS) {
    socket.emit('server_full');
    socket.disconnect(true);
    return;
  }

  const index = players.size;

  const player = {
    id: socket.id,
    x: Math.random() * 8 - 4,
    z: Math.random() * 8 - 4,
    color: colors[index % colors.length],
    input: { x: 0, z: 0 }
  };

  players.set(socket.id, player);

  console.log('Player joined:', socket.id);

  socket.emit('init', { id: socket.id });

  socket.on('input', (data) => {
    if (!players.has(socket.id)) return;

    let x = Number(data?.x);
    let z = Number(data?.z);

    if (!Number.isFinite(x) || !Number.isFinite(z)) return;

    x = Math.max(-1, Math.min(1, x));
    z = Math.max(-1, Math.min(1, z));

    const length = Math.hypot(x, z);

    if (length > 1) {
      x /= length;
      z /= length;
    }

    player.input = { x, z };
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    console.log('Player left:', socket.id);
  });
});

setInterval(() => {
  const delta = 0.05;

  for (const player of players.values()) {
    player.x += player.input.x * SPEED * delta;
    player.z += player.input.z * SPEED * delta;

    player.x = Math.max(-45, Math.min(45, player.x));
    player.z = Math.max(-45, Math.min(45, player.z));
  }

  if (players.size > 0) {
    io.emit('state', {
      players: Array.from(players.values()).map(player => ({
        id: player.id,
        x: player.x,
        z: player.z,
        color: player.color
      }))
    });
  }
}, 50);

httpServer.listen(PORT, () => {
  console.log(`CHHUAN CHHUPAYI server running on port ${PORT}`);
});
