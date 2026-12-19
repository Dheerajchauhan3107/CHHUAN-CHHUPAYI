import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { GameService } from './game.js';

const portValue = Number(process.env.PORT || 3001);
const port = Number.isInteger(portValue) && portValue > 0 ? portValue : 3001;
const hideSeconds = configuredSeconds(process.env.HIDE_SECONDS, 30, 5);
const seekSeconds = configuredSeconds(process.env.SEEK_SECONDS, 180, 10);
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: [
      'http://localhost:5173',
      'http://127.0.0.1:5173'
    ],
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 10_000
});

const root = fileURLToPath(new URL('../', import.meta.url));
const builtClient = join(root, 'dist');

app.get('/health', (_request, response) => {
  response.json({ ok: true, service: 'chhuan-chhupayi', rooms: game.rooms.size });
});

if (existsSync(builtClient)) {
  app.use(express.static(builtClient));
  app.get(/.*/, (_request, response) => {
    response.sendFile(join(builtClient, 'index.html'));
  });
}

const game = new GameService(io, { hideSeconds, seekSeconds });

httpServer.listen(port, () => {
  console.log(`CHHUAN CHHUPAYI server listening on http://localhost:${port}`);
  console.log(`Round settings: ${hideSeconds}s hide / ${seekSeconds}s seek`);
});

function shutdown() {
  game.stop();
  io.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

function configuredSeconds(value, fallback, minimum) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(minimum, parsed) : fallback;
}
