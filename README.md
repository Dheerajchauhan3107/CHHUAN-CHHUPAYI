# CHHUAN CHHUPAYI

**A multiplayer 3D village hide-and-seek game by DC DEVELOPERS**
**LEARN · BUILD · SECURE**

Create a room, invite friends with its five-character code, and play in a procedural low-poly Indian village. One player is chosen as the seeker; the hiders get a head start, then try to stay hidden until time runs out.

## Requirements

- Node.js 20.19+ (or 22.12+)
- npm
- A desktop browser with WebGL enabled

## Run locally

```powershell
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The Vite client runs on port `5173`; the Express and Socket.IO server runs on port `3001`. Share the room code with another player on the same reachable server.

To run the production build:

```powershell
npm run build
npm start
```

Then open [http://localhost:3001](http://localhost:3001). The server serves the generated `dist` client when that directory exists.

## Deploy on Render

The [render.yaml](./render.yaml) Blueprint builds and serves both the Vite client and Socket.IO server from one Node web service. Push this repository to GitHub, then in Render choose **New → Blueprint**, select `CHHUAN-CHHUPAYI`, and apply the `render.yaml` Blueprint. Render provides the public `https://<service-name>.onrender.com` URL; share that URL with players. Its free plan may spin down after inactivity, so the first connection after a quiet period can take longer.

## Configuration

Set environment variables before starting the server. Timings are seconds; the server enforces a 5-second minimum hiding phase and a 10-second minimum seeking phase.

```powershell
$env:PORT = '3001'
$env:HIDE_SECONDS = '30'
$env:SEEK_SECONDS = '180'
npm run dev
```

## Play

1. Choose a nickname and outfit color.
2. Create a room or enter a friend's five-character room code.
3. Have at least two connected players join. Each player marks ready; the host starts the round once everyone is ready.
4. The server selects a seeker. During the hiding phase, the seeker is held at the village center while hiders find a house or bush.
5. After the countdown, the seeker can tag nearby hiders. Hiders win if any remain when seeking time expires.

| Input | Action |
| --- | --- |
| W / A / S / D or arrow keys | Move |
| Shift | Sprint |
| Space | Jump |
| Right mouse drag | Rotate camera |
| Mouse wheel | Zoom |
| V | Switch camera mode |
| E | Enter/exit a house or hide near a bush |
| F | Toggle hiding in a valid hiding spot |
| G | Tag a nearby hider as seeker |
| Esc | Open/close the local pause menu |

On touch devices, use the on-screen joystick and action buttons; drag the scene to rotate the camera. The pause menu is local—the round continues for other players.

## Project layout

```text
client/
  index.html
  src/
    main.js           # client game loop, player controller and camera
    environment.js    # Three.js scene, village, houses, vegetation and animals
    world-layout.js   # shared house and hiding-spot positions
    ui.js             # lobby, HUD, settings, pause and results
    audio.js          # generated ambient wind audio
    styles.css
server/
  index.js            # Express, Socket.IO and health endpoint
  game.js             # room lifecycle, roles, timers, movement and tagging
  collision.js        # shared-layout movement and hiding validation
  game.test.js        # Socket.IO integration and collision tests
vite.config.js
```

## Tests

```powershell
npm test
npm run build
```

The Node test suite covers room creation/joining, the eight-player cap, reconnection, ready/start/restart flow, seeker release and round timers, synchronized movement, house entry/exit, collision bounds, hiding validation, hidden-player position privacy, and server-validated tagging.

## Known limitations

- Rooms and scores exist only in the current Node process; there is no persistence, matchmaking service, or multi-server adapter.
- Movement, roles, house transitions, timers, hiding eligibility, and captures are server-validated. Client-side prediction is reconciled to server positions, but this is not a full lag-compensation or adversarial anti-cheat system.
- House interiors have room-boundary collision; individual beds, tables, and other furniture are decorative and can be walked through.
- Jumping is a server-synchronized visual hop rather than full platforming physics. Village animals are decorative and do not collide with players.
- The village uses original procedural geometry and generated ambient wind; it has no recorded voice, authored character animations, or licensed third-party asset packs.
- No physical mobile-device or low-end GPU performance benchmark has been run. Desktop browser loading and local Socket.IO room creation were smoke-tested; server multiplayer behavior is covered by automated two-client tests.
- Vite reports a 618 kB minified application JavaScript chunk (about 160 kB gzip). The initial browser download is larger than ideal for slow connections.
