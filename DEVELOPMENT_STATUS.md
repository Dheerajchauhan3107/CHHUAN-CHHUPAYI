# Development status

## Current delivery

CHHUAN CHHUPAYI now includes a browser-based Three.js village, room lobby, ready/start flow, Socket.IO multiplayer, hiding/seeking rounds, scoreboard, pause/settings/results UI, keyboard and touch controls, and a production client build.

## Implemented

- Procedural village houses with interiors, vegetation, farms, well, pump, fences, haystacks, and animated decorative animals.
- Shared house, bush, and tree layout used by client rendering/collision and server movement validation.
- House entry/exit validated by the server; hiders can hide in a house or near a bush.
- Room codes, nickname and outfit selection, ready state, host controls, eight connected-player limit, and player roster.
- Random seeker selection, configurable hiding/seeking timers, seeker release, tagging, win conditions, scores, and round restart.
- Server-owned movement, speed limits, map/house/vegetation collision, jump state, hidden-player position privacy for seekers, disconnect handling, and 60-second reconnection grace.
- Third-person, first-person, and orbit cameras; keyboard movement, sprint, jump, house/hide/tag actions, mobile joystick, touch camera rotation, and action buttons.
- Responsive lobby/HUD/pause/settings/results UI, browser-persisted player identity and preferences, and optional procedurally generated ambient wind.
- Express health endpoint and production static-client serving.
- Render Blueprint deployment configuration for the combined Vite/Express/Socket.IO service.

## Verification run

- `npm test` — **6 tests passed**. Covers room capacity, reconnect identity, ready/start/restart and role selection, synchronized movement, hiding/seek timer transitions, house entry/exit, map/house collision bounds, hidden-position privacy, and seeker-only tagging/win resolution.
- `npm run build` — **passed** with Vite 8.4.4. The generated JavaScript is 618 kB minified (about 160 kB gzip); Vite reports its standard large-chunk warning.
- Browser smoke test — **passed**. Two browser pages joined one room, readied, started a round, and displayed distinct seeker/hider roles and a live timer. The production static page and `/health` endpoint also loaded.
- A second physical browser/device, low-end hardware, and production deployment were not tested.

## Known limitations

- In-memory rooms/scores; one server process; no persistence or multi-node Socket.IO adapter.
- Simplified room-level interior collision; furniture is not solid.
- Jump is a synchronized visual hop, not full vertical world physics. Animals are decorative.
- Generated ambient wind only; no recorded ambience, voice, or external assets.
- No mobile-device or low-end GPU benchmark. Performance may vary with browser and hardware.
- The production client has one 618 kB minified JavaScript chunk.

## Run and configure

See [README.md](./README.md) for setup, controls, environment variables, and test commands.
