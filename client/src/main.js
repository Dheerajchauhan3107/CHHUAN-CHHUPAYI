import * as THREE from 'three';
import { io } from 'socket.io-client';
import { createAmbientAudio } from './audio.js';
import { createGameUI } from './ui.js';
import {
  animals,
  bushPositions,
  camera,
  houseAreas,
  houseColliders,
  houseInteriors,
  material,
  renderer,
  scene,
  solidObstacles
} from './environment.js';

const socket = io();
const ambientAudio = createAmbientAudio();
renderer.shadowMap.enabled = localStorage.getItem('chhuan-chhupayi-shadows') !== 'false';
window.addEventListener('game:setting', event => {
  if (typeof event.detail.shadows === 'boolean') {
    renderer.shadowMap.enabled = event.detail.shadows;
  }
  if (typeof event.detail.sound === 'boolean') {
    ambientAudio.setEnabled(event.detail.sound).catch(error => {
      console.warn('Ambient audio could not be started:', error);
    });
  }
});

// ========================================
// PART 5 - PLAYER MODELS AND MULTIPLAYER
// ========================================

const playerModels = new Map();

let myId = null;

// Local player movement
const keys = {};

let localPosition = new THREE.Vector3(0, 0, 0);
let predictedPosition = new THREE.Vector3(0, 0, 0);

let moveDirection = new THREE.Vector3();
let playerSpeed = 5;

// Player dimensions
const PLAYER_RADIUS = 0.42;
const PLAYER_HEIGHT = 1.8;

// Network interpolation
const NETWORK_UPDATE_INTERVAL = 1 / 30;
let networkTimer = 0;
let jumpPending = false;
let localHidden = false;

const gameUI = createGameUI(socket, {
  onJoined(result) {
    myId = result.playerId;
    const self = result.players.find(player => player.id === myId);
    if (self) {
      predictedPosition.set(self.x, 0, self.z);
      localPosition.copy(predictedPosition);
    }
  },
  onTag: tagNearestPlayer,
  onJump() {
    if (!gameUI.paused) jumpPending = true;
  }
});

function tagNearestPlayer() {
  const state = gameUI.getRoomState();
  if (!state || state.phase !== 'seeking') return;
  socket.emit('player:tag', null);
}

// ========================================
// PLAYER MODEL
// ========================================

function createPlayerModel(id, color) {
  const group = new THREE.Group();

  const skinMaterial = material('#d9a17b');
  const shirtMaterial = material(color || '#64a5ff');
  const pantsMaterial = material('#303c55');
  const shoeMaterial = material('#252525');

  // Body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.78, 0.38),
    shirtMaterial
  );

  body.position.y = 1.05;
  body.castShadow = true;
  group.add(body);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 12),
    skinMaterial
  );

  head.position.y = 1.68;
  head.castShadow = true;
  group.add(head);

  // Hair
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.245, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    material('#292019')
  );

  hair.position.y = 1.75;
  group.add(hair);

  // Arms
  const arms = [];

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.67, 0.2),
      shirtMaterial
    );

    arm.position.set(side * 0.43, 1.05, 0);
    arm.castShadow = true;

    group.add(arm);
    arms.push(arm);
  }

  // Legs
  const legs = [];

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.68, 0.25),
      pantsMaterial
    );

    leg.position.set(side * 0.17, 0.36, 0);
    leg.castShadow = true;

    group.add(leg);
    legs.push(leg);

    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.27, 0.13, 0.38),
      shoeMaterial
    );

    shoe.position.set(side * 0.17, 0.08, 0.06);
    group.add(shoe);
  }

  scene.add(group);

  return {
    id,
    group,
    legs,
    arms,
    targetPosition: new THREE.Vector3(),
    moving: false,
    walkTime: 0
  };
}

// ========================================
// ADD OR UPDATE PLAYER
// ========================================

function getOrCreatePlayer(data) {
  let player = playerModels.get(data.id);

  if (!player) {
    player = createPlayerModel(data.id, data.color);
    playerModels.set(data.id, player);
  }

  player.targetPosition.set(data.x, data.y || 0, data.z);

  return player;
}

// ========================================
// SOCKET EVENTS
// ========================================

socket.on('room:state', (data) => {
  if (!data || !Array.isArray(data.players)) return;

  const activeIds = new Set();

  for (const dataPlayer of data.players) {
    activeIds.add(dataPlayer.id);

    const player = getOrCreatePlayer(dataPlayer);
    player.group.visible = !dataPlayer.hidden;

    if (dataPlayer.id === myId) {
      // Server position is the reference position.
      // Avoid snapping during normal movement.
      const serverPosition = new THREE.Vector3(
        dataPlayer.x,
        dataPlayer.y || 0,
        dataPlayer.z
      );

      const correctionDistance =
        predictedPosition.distanceTo(serverPosition);

      if (correctionDistance > 2.5) {
        predictedPosition.set(serverPosition.x, 0, serverPosition.z);
        localPosition.copy(predictedPosition);
      } else {
        predictedPosition.x = THREE.MathUtils.lerp(
          predictedPosition.x,
          serverPosition.x,
          0.22
        );
        predictedPosition.z = THREE.MathUtils.lerp(
          predictedPosition.z,
          serverPosition.z,
          0.22
        );
        localPosition.copy(predictedPosition);
      }
      player.group.position.y = serverPosition.y;
      localHidden = Boolean(dataPlayer.hidden);

      continue;
    }
  }

  // Remove disconnected players
  for (const [id, player] of playerModels) {
    if (!activeIds.has(id)) {
      scene.remove(player.group);
      playerModels.delete(id);
    }
  }
});

// ========================================
// KEYBOARD INPUT
// ========================================

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();

  if (
    key === 'w' ||
    key === 'a' ||
    key === 's' ||
    key === 'd' ||
    key.startsWith('arrow') ||
    key === ' '
  ) {
    event.preventDefault();
  }

  keys[key] = true;
  if (key === ' ' && !event.repeat) jumpPending = true;
  if (key === 'g' && !event.repeat) tagNearestPlayer();
});

window.addEventListener('keyup', (event) => {
  keys[event.key.toLowerCase()] = false;
});

window.addEventListener('blur', () => {
  for (const key in keys) {
    keys[key] = false;
  }
});

// ========================================
// COLLISION HELPERS
// ========================================

function isInsideWorldBoundary(x, z) {
  return (
    x >= -59 &&
    x <= 59 &&
    z >= -59 &&
    z <= 59
  );
}

function isBlockedByObstacle(x, z) {
  for (const obstacle of solidObstacles) {
    const dx = x - obstacle.x;
    const dz = z - obstacle.z;

    const distance = Math.hypot(dx, dz);

    if (distance < PLAYER_RADIUS + obstacle.radius) {
      return true;
    }
  }

  return false;
}

// House wall collision will be completed in Part 7.

function canMoveTo(x, z) {
  if (!isInsideWorldBoundary(x, z)) return false;

  if (isBlockedByObstacle(x, z)) return false;

  if (isBlockedByHouse(x, z)) return false;

  return true;
}

// ========================================
// LOCAL MOVEMENT
// ========================================

function updateLocalMovement(delta) {
  if (!myId) return;

  let forward = 0;
  let sideways = 0;
  let moveX = 0;
  let moveZ = 0;

  if (keys.w || keys.arrowup) forward += 1;
  if (keys.s || keys.arrowdown) forward -= 1;
  if (keys.a || keys.arrowleft) sideways -= 1;
  if (keys.d || keys.arrowright) sideways += 1;
  const touch = gameUI.touchMove;
  sideways += touch.x;
  forward -= touch.z;

  moveDirection.set(sideways, 0, -forward);

  const activePhase = ['hiding', 'seeking'].includes(gameUI.getRoomState()?.phase);
  const moving = activePhase && !gameUI.paused && moveDirection.lengthSq() > 0;

  if (moving) {
    moveDirection.normalize();

    // Camera-relative movement
    const angle = cameraYaw;

    moveX =
      moveDirection.x * Math.cos(angle) +
      moveDirection.z * Math.sin(angle);

    moveZ =
      -moveDirection.x * Math.sin(angle) +
      moveDirection.z * Math.cos(angle);

    const sprinting = keys.shift || touch.sprint;
    const speed = sprinting ? 7.5 : playerSpeed;
    const dx = moveX * speed * delta;
    const dz = moveZ * speed * delta;

    const nextX = predictedPosition.x + dx;
    const nextZ = predictedPosition.z + dz;

    // Separate axis checks allow sliding along obstacles.
    if (canMoveTo(nextX, predictedPosition.z)) {
      predictedPosition.x = nextX;
    }

    if (canMoveTo(predictedPosition.x, nextZ)) {
      predictedPosition.z = nextZ;
    }
  }

  localPosition.copy(predictedPosition);

  const player = playerModels.get(myId);

  if (player) {
    player.group.position.copy(localPosition);

    if (moving) {
      player.group.rotation.y = Math.atan2(
        moveX,
        moveZ
      );
    }

    player.moving = moving;
  }

  networkTimer += delta;

  if (networkTimer >= NETWORK_UPDATE_INTERVAL) {
    networkTimer = 0;

    socket.emit('player:input', {
      x: moving ? moveX : 0,
      z: moving ? moveZ : 0,
      sprint: moving && Boolean(keys.shift || touch.sprint),
      jump: jumpPending
    });
    jumpPending = false;
  }
}

// ========================================
// PLAYER ANIMATION
// ========================================

function animatePlayer(player, delta) {
  if (!player) return;

  if (player.moving) {
    player.walkTime += delta * 9;

    const swing = Math.sin(player.walkTime) * 0.42;

    player.legs[0].rotation.x = swing;
    player.legs[1].rotation.x = -swing;

    player.arms[0].rotation.x = -swing * 0.7;
    player.arms[1].rotation.x = swing * 0.7;
  } else {
    player.legs[0].rotation.x = 0;
    player.legs[1].rotation.x = 0;

    player.arms[0].rotation.x = 0;
    player.arms[1].rotation.x = 0;
  }
}

console.log('Multiplayer player system loaded');

// ========================================
// PART 6 - CAMERA SYSTEM
// ========================================

// ========================================
// CAMERA SETTINGS
// ========================================

let cameraMode = 'third';

let cameraYaw = 0;
let cameraPitch = 0.28;

let cameraDistance = 9;

const MIN_CAMERA_DISTANCE = 3;
const MAX_CAMERA_DISTANCE = 22;

const MIN_CAMERA_PITCH = -0.15;
const MAX_CAMERA_PITCH = 1.05;

const cameraTarget = new THREE.Vector3();
const desiredCameraPosition = new THREE.Vector3();

let isCameraDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;

// ========================================
// CAMERA MODE UI
// ========================================

const cameraUI = document.createElement('div');

cameraUI.id = 'camera-controls';

cameraUI.style.position = 'fixed';
cameraUI.style.right = '18px';
cameraUI.style.top = 'auto';
cameraUI.style.bottom = '18px';
cameraUI.style.zIndex = '10';
cameraUI.style.display = 'flex';
cameraUI.style.flexDirection = 'column';
cameraUI.style.gap = '7px';
cameraUI.style.padding = '10px';
cameraUI.style.background = 'rgba(15, 20, 25, 0.78)';
cameraUI.style.border = '1px solid rgba(255,255,255,0.2)';
cameraUI.style.borderRadius = '10px';
cameraUI.style.color = 'white';
cameraUI.style.fontFamily = 'Arial, sans-serif';

const cameraLabel = document.createElement('div');

cameraLabel.textContent = 'CAMERA';
cameraLabel.style.fontSize = '11px';
cameraLabel.style.fontWeight = 'bold';
cameraLabel.style.letterSpacing = '1px';

cameraUI.appendChild(cameraLabel);

const cameraSelect = document.createElement('select');

cameraSelect.style.padding = '7px';
cameraSelect.style.borderRadius = '6px';
cameraSelect.style.background = '#202b36';
cameraSelect.style.color = 'white';
cameraSelect.style.border = '1px solid #64748b';

const cameraModes = [
  ['third', 'Third Person'],
  ['first', 'First Person'],
  ['free', 'Free / Orbit']
];

for (const [value, label] of cameraModes) {
  const option = document.createElement('option');

  option.value = value;
  option.textContent = label;

  cameraSelect.appendChild(option);
}

cameraUI.appendChild(cameraSelect);

const resetCameraButton = document.createElement('button');

resetCameraButton.textContent = 'Reset Camera';

resetCameraButton.style.padding = '7px';
resetCameraButton.style.borderRadius = '6px';
resetCameraButton.style.border = 'none';
resetCameraButton.style.background = '#3d668b';
resetCameraButton.style.color = 'white';
resetCameraButton.style.cursor = 'pointer';

cameraUI.appendChild(resetCameraButton);

document.body.appendChild(cameraUI);

// ========================================
// CAMERA MODE SETTER
// ========================================

function setCameraMode(mode) {
  if (!cameraModes.some(([value]) => value === mode)) {
    return;
  }

  cameraMode = mode;
  cameraSelect.value = mode;
}

cameraSelect.addEventListener('change', () => {
  setCameraMode(cameraSelect.value);
});

// ========================================
// CAMERA RESET
// ========================================

function resetCamera() {
  cameraYaw = 0;
  cameraPitch = 0.28;
  cameraDistance = 9;

  camera.position.set(0, 8, 12);
}

resetCameraButton.addEventListener('click', resetCamera);

// ========================================
// MOUSE CAMERA ROTATION
// ========================================

renderer.domElement.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 2 && event.pointerType !== 'touch') return;

  isCameraDragging = true;

  lastMouseX = event.clientX;
  lastMouseY = event.clientY;

  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (!isCameraDragging) return;

  const deltaX = event.clientX - lastMouseX;
  const deltaY = event.clientY - lastMouseY;

  lastMouseX = event.clientX;
  lastMouseY = event.clientY;

  cameraYaw -= deltaX * 0.005 * gameUI.sensitivity;
  cameraPitch -= deltaY * 0.004 * gameUI.sensitivity;

  cameraPitch = THREE.MathUtils.clamp(
    cameraPitch,
    MIN_CAMERA_PITCH,
    MAX_CAMERA_PITCH
  );
});

renderer.domElement.addEventListener('pointerup', () => {
  isCameraDragging = false;
});

renderer.domElement.addEventListener('pointercancel', () => {
  isCameraDragging = false;
});

// ========================================
// CAMERA ZOOM
// ========================================

renderer.domElement.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();

    if (cameraMode === 'first') return;

    cameraDistance += event.deltaY * 0.008;

    cameraDistance = THREE.MathUtils.clamp(
      cameraDistance,
      MIN_CAMERA_DISTANCE,
      MAX_CAMERA_DISTANCE
    );
  },
  { passive: false }
);

// ========================================
// CAMERA KEYBOARD SHORTCUTS
// ========================================

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;

  const key = event.key.toLowerCase();

  if (key === 'v') {
    const modes = ['third', 'first', 'free'];

    const currentIndex = modes.indexOf(cameraMode);

    setCameraMode(
      modes[(currentIndex + 1) % modes.length]
    );
  }

  if (key === 'r') {
    resetCamera();
  }
});

// ========================================
// CAMERA UPDATE
// ========================================

function updateCamera(delta, player) {
  if (!player) return;

  const playerPosition = player.group.position;

  if (cameraMode === 'first') {
    // First-person camera
    cameraTarget.set(
      playerPosition.x,
      playerPosition.y + 1.58,
      playerPosition.z
    );

    const direction = new THREE.Vector3(
      Math.sin(cameraYaw) * Math.cos(cameraPitch),
      Math.sin(cameraPitch),
      -Math.cos(cameraYaw) * Math.cos(cameraPitch)
    );

    desiredCameraPosition.copy(cameraTarget);

    camera.position.lerp(
      desiredCameraPosition,
      1 - Math.exp(-12 * delta)
    );

    camera.lookAt(
      cameraTarget.clone().add(direction.multiplyScalar(10))
    );

    return;
  }

  if (cameraMode === 'third') {
    cameraTarget.set(
      playerPosition.x,
      playerPosition.y + 1.25,
      playerPosition.z
    );
  } else {
    // Free / orbit camera
    cameraTarget.set(
      playerPosition.x,
      playerPosition.y + 0.8,
      playerPosition.z
    );
  }

  const horizontalDistance =
    cameraDistance * Math.cos(cameraPitch);

  const verticalDistance =
    cameraDistance * Math.sin(cameraPitch);

  desiredCameraPosition.set(
    cameraTarget.x + Math.sin(cameraYaw) * horizontalDistance,
    cameraTarget.y + verticalDistance,
    cameraTarget.z + Math.cos(cameraYaw) * horizontalDistance
  );

  camera.position.lerp(
    desiredCameraPosition,
    1 - Math.exp(-8 * delta)
  );

  camera.lookAt(cameraTarget);
}

console.log('Camera system loaded');

// ========================================
// PART 7 - HOUSE SYSTEM
// ========================================

// ========================================
// HOUSE STATE
// ========================================

let currentHouse = null;
let isInsideHouse = false;

const houseInteractionDistance = 2.2;

// Keep track of exterior visibility
let exteriorVisibility = new Map();

// ========================================
// WORLD TO HOUSE LOCAL COORDINATES
// ========================================

function worldToHouseLocal(x, z, house) {
  const dx = x - house.x;
  const dz = z - house.z;

  const cos = Math.cos(house.rotation);
  const sin = Math.sin(house.rotation);

  return {
    x: cos * dx - sin * dz,
    z: sin * dx + cos * dz
  };
}

// ========================================
// HOUSE COLLISION
// ========================================

function isBlockedByHouse(x, z) {
  if (isInsideHouse) return false;

  for (const house of houseColliders) {
    const local = worldToHouseLocal(x, z, house);

    const halfWidth = house.width / 2;
    const halfDepth = house.depth / 2;

    const radius = PLAYER_RADIUS;

    const insideX =
      local.x > -halfWidth - radius &&
      local.x < halfWidth + radius;

    const insideZ =
      local.z > -halfDepth - radius &&
      local.z < halfDepth + radius;

    if (!insideX || !insideZ) continue;

    // Front wall has a doorway in the center.
    const nearFrontWall =
      local.z > halfDepth - radius;

    const insideDoorWidth =
      Math.abs(local.x) < house.doorWidth / 2 - radius * 0.2;

    if (nearFrontWall && insideDoorWidth) {
      continue;
    }

    return true;
  }

  return false;
}

// ========================================
// FIND NEAREST HOUSE
// ========================================

function findNearbyHouse(x, z) {
  let nearest = null;
  let nearestDistance = Infinity;

  for (const house of houseAreas) {
    const local = worldToHouseLocal(x, z, house);

    const distance = Math.hypot(
      local.x,
      local.z - house.depth / 2
    );

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = house;
    }
  }

  if (nearestDistance <= houseInteractionDistance) {
    return nearest;
  }

  return null;
}

// ========================================
// INDOOR VISIBILITY
// ========================================

function setIndoorVisibility(house) {
  exteriorVisibility.clear();

  const playerGroups = new Set();

  if (typeof playerModels !== 'undefined') {
    for (const player of playerModels.values()) {
      playerGroups.add(player.group);
    }
  }

  const selectedInterior = house?.interior || null;

  for (const object of scene.children) {
    if (
      object.isLight ||
      object === selectedInterior ||
      playerGroups.has(object)
    ) {
      continue;
    }

    exteriorVisibility.set(object, object.visible);
    object.visible = false;
  }

  if (selectedInterior) {
    selectedInterior.visible = true;
  }
}

function restoreExteriorVisibility() {
  for (const [object, wasVisible] of exteriorVisibility) {
    object.visible = wasVisible;
  }

  exteriorVisibility.clear();

  for (const house of houseInteriors) {
    house.visible = false;
  }
}

// ========================================
// ENTER HOUSE
// ========================================

function enterHouse(house) {
  if (!house || isInsideHouse) return;

  const houseId = houseAreas.indexOf(house);
  socket.emit('house:enter', { houseId }, result => {
    if (!result?.ok) {
      gameUI.notice(result?.error || 'Could not enter that house.');
      return;
    }

    currentHouse = house;
    isInsideHouse = true;
    predictedPosition.set(result.position.x, 0, result.position.z);
    localPosition.copy(predictedPosition);

    const player = playerModels.get(myId);
    if (player) player.group.position.copy(localPosition);

    setIndoorVisibility(house);
    cameraMode = 'third';
    cameraSelect.value = 'third';
    cameraDistance = 5;
    cameraYaw = Math.PI;
  });
}

// ========================================
// EXIT HOUSE
// ========================================

function exitHouse() {
  if (!isInsideHouse || !currentHouse) return;

  socket.emit('house:exit', result => {
    if (!result?.ok) {
      gameUI.notice(result?.error || 'Could not leave that house.');
      return;
    }
    predictedPosition.set(result.position.x, 0, result.position.z);
    localPosition.copy(predictedPosition);

    const player = playerModels.get(myId);
    if (player) player.group.position.copy(localPosition);

    restoreExteriorVisibility();
    isInsideHouse = false;
    currentHouse = null;
    cameraDistance = 9;
    cameraYaw = 0;
    cameraPitch = 0.28;
  });
}

// ========================================
// HOUSE INTERACTION UI
// ========================================

const housePrompt = document.createElement('div');

housePrompt.id = 'house-prompt';

housePrompt.style.position = 'fixed';
housePrompt.style.left = '50%';
housePrompt.style.bottom = '90px';
housePrompt.style.transform = 'translateX(-50%)';
housePrompt.style.padding = '12px 20px';
housePrompt.style.borderRadius = '8px';
housePrompt.style.background = 'rgba(15,20,25,0.85)';
housePrompt.style.color = 'white';
housePrompt.style.fontFamily = 'Arial, sans-serif';
housePrompt.style.fontSize = '14px';
housePrompt.style.display = 'none';
housePrompt.style.zIndex = '1001';
housePrompt.style.pointerEvents = 'none';

document.body.appendChild(housePrompt);

// ========================================
// INTERACTION KEY
// ========================================

let interactionPressed = false;
let hidePressed = false;

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;

  if (event.key.toLowerCase() === 'e') {
    interactionPressed = true;
  }
  if (event.key.toLowerCase() === 'f') hidePressed = true;
});

function updateHouseInteraction() {
  if (!myId) return;

  const player = playerModels.get(myId);

  if (!player) return;

  if (isInsideHouse) {
    housePrompt.textContent = 'E: exit house  ·  F: hide';
    housePrompt.style.display = 'block';

    if (interactionPressed) {
      exitHouse();
    }
  } else {
    const nearbyHouse = findNearbyHouse(
      player.group.position.x,
      player.group.position.z
    );

    if (nearbyHouse) {
      housePrompt.textContent = 'Press E to enter house  ·  F to hide';
      housePrompt.style.display = 'block';

      if (interactionPressed) enterHouse(nearbyHouse);
    } else {
      const nearbyBush = bushPositions.some(([x, z]) =>
        Math.hypot(player.group.position.x - x, player.group.position.z - z) <= 2.2
      );
      housePrompt.textContent = nearbyBush
        ? 'Press E to hide in the bushes'
        : 'Press F to hide  ·  E to enter a house';
      housePrompt.style.display = nearbyBush || hidePressed ? 'block' : 'none';
      if (interactionPressed && nearbyBush) {
        socket.emit('player:hide', !localHidden);
      }
    }
  }

  if (hidePressed && ['hiding', 'seeking'].includes(gameUI.getRoomState()?.phase)) {
    socket.emit('player:hide', !localHidden);
  }
}

// ========================================
// INDOOR CAMERA POSITIONING
// ========================================

function updateIndoorCamera(delta, player) {
  if (!isInsideHouse || !currentHouse || !player) {
    return false;
  }

  const room = currentHouse;

  const target = new THREE.Vector3(
    player.group.position.x,
    player.group.position.y + 1.25,
    player.group.position.z
  );

  const distance =
    cameraMode === 'first' ? 0 : cameraDistance;

  const horizontal =
    distance * Math.cos(cameraPitch);

  const vertical =
    distance * Math.sin(cameraPitch);

  const desired = new THREE.Vector3(
    target.x + Math.sin(cameraYaw) * horizontal,
    target.y + vertical,
    target.z + Math.cos(cameraYaw) * horizontal
  );

  camera.position.lerp(
    desired,
    1 - Math.exp(-9 * delta)
  );

  if (cameraMode === 'first') {
    const direction = new THREE.Vector3(
      Math.sin(cameraYaw) * Math.cos(cameraPitch),
      Math.sin(cameraPitch),
      -Math.cos(cameraYaw) * Math.cos(cameraPitch)
    );

    camera.lookAt(target.clone().add(direction.multiplyScalar(8)));
  } else {
    camera.lookAt(target);
  }

  return true;
}

// ========================================
// INTERACTION STATE RESET
// ========================================

function finishHouseInteractionFrame() {
  interactionPressed = false;
  hidePressed = false;
}

console.log('House entry, exit and collision system loaded');

// ========================================
// PART 8 - MAIN GAME LOOP AND INTEGRATION
// ========================================

// ========================================
// GAME CLOCK
// ========================================

const gameClock = new THREE.Timer();
gameClock.connect(document);

let gameRunning = true;

// ========================================
// INDOOR VISIBILITY FIX
// ========================================

function refreshIndoorVisibility() {
  if (!isInsideHouse || !currentHouse) return;

  const interior = currentHouse.interior;

  if (interior) {
    interior.visible = true;
  }
}

// ========================================
// INDOOR MOVEMENT LIMIT
// ========================================

function keepPlayerInsideRoom() {
  if (!isInsideHouse || !currentHouse) return;

  const house = currentHouse;

  const local = worldToHouseLocal(
    predictedPosition.x,
    predictedPosition.z,
    house
  );

  const halfWidth = house.width / 2;
  const halfDepth = house.depth / 2;

  // Keep the player inside the room.
  // The front doorway remains available for exit.
  local.x = THREE.MathUtils.clamp(
    local.x,
    -halfWidth + PLAYER_RADIUS,
    halfWidth - PLAYER_RADIUS
  );

  local.z = THREE.MathUtils.clamp(
    local.z,
    -halfDepth + PLAYER_RADIUS,
    halfDepth + PLAYER_RADIUS
  );

  const cos = Math.cos(house.rotation);
  const sin = Math.sin(house.rotation);

  predictedPosition.x =
    house.x + cos * local.x + sin * local.z;

  predictedPosition.z =
    house.z - sin * local.x + cos * local.z;

  localPosition.copy(predictedPosition);

  const player = playerModels.get(myId);

  if (player) {
    player.group.position.copy(localPosition);
  }
}

// ========================================
// ANIMAL ANIMATION
// ========================================

function updateAnimals(delta, elapsedTime) {
  for (const animal of animals) {
    const angle =
      elapsedTime * animal.speed + animal.phase;

    const x =
      animal.center.x + Math.cos(angle) * animal.radius;

    const z =
      animal.center.z + Math.sin(angle) * animal.radius;

    animal.model.group.position.set(x, 0, z);

    animal.model.group.rotation.y = -angle;

    const walking =
      Math.sin(elapsedTime * 5 + animal.phase);

    if (animal.model.legs) {
      for (let i = 0; i < animal.model.legs.length; i++) {
        animal.model.legs[i].rotation.x =
          Math.sin(
            elapsedTime * 6 +
            animal.phase +
            i * Math.PI
          ) * 0.25;
      }
    }

    if (animal.model.tail) {
      animal.model.tail.rotation.z =
        0.4 + walking * 0.15;
    }
  }
}

// ========================================
// REMOTE PLAYER INTERPOLATION
// ========================================

function updateRemotePlayers(delta) {
  const alpha = 1 - Math.exp(-12 * delta);

  for (const [id, player] of playerModels) {
    if (id === myId) continue;

    player.group.position.lerp(
      player.targetPosition,
      alpha
    );

    const dx =
      player.targetPosition.x - player.group.position.x;

    const dz =
      player.targetPosition.z - player.group.position.z;

    const distance = Math.hypot(dx, dz);

    player.moving = distance > 0.025;

    if (player.moving) {
      player.group.rotation.y = Math.atan2(dx, dz);
    }
  }
}

// ========================================
// PLAYER ANIMATIONS
// ========================================

function updateAllPlayerAnimations(delta) {
  for (const player of playerModels.values()) {
    animatePlayer(player, delta);
  }
}

// ========================================
// MAIN ANIMATION LOOP
// ========================================

function animate() {
  if (!gameRunning) return;

  requestAnimationFrame(animate);

  gameClock.update();
  const delta = Math.min(gameClock.getDelta(), 0.05);
  const elapsedTime = gameClock.getElapsed();

  // Local player movement
  updateLocalMovement(delta);

  // Keep indoor player inside the room
  keepPlayerInsideRoom();

  // House interaction
  updateHouseInteraction();
  finishHouseInteractionFrame();

  // Player updates
  updateRemotePlayers(delta);
  updateAllPlayerAnimations(delta);

  // Animal movement
  updateAnimals(delta, elapsedTime);

  // Indoor / outdoor camera
  const localPlayer = playerModels.get(myId);

  if (localPlayer) {
    if (isInsideHouse) {
      refreshIndoorVisibility();
      updateIndoorCamera(delta, localPlayer);
    } else {
      updateCamera(delta, localPlayer);
    }
  }

  // Render scene
  renderer.render(scene, camera);
}

// ========================================
// WINDOW RESIZE
// ========================================

window.addEventListener('resize', () => {
  camera.aspect =
    window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
  );
});

// ========================================
// INITIAL RENDER SETTINGS
// ========================================

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 2)
);

renderer.setSize(
  window.innerWidth,
  window.innerHeight
);

// ========================================
// START GAME
// ========================================

animate();

console.log('================================');
console.log('CHHUAN CHHUPAYI');
console.log('Multiplayer village game started');
console.log('Camera: V to switch modes');
console.log('Interact: E to enter / exit houses');
console.log('Movement: WASD / Arrow keys');
console.log('================================');
