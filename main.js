
import * as THREE from 'three';
import { io } from 'socket.io-client';

// Multiplayer connection
const socket = io('http://localhost:3001');

const statusElement = document.getElementById('status');
const playersElement = document.getElementById('players');

// Three.js setup
const canvas = document.getElementById('game');

const scene = new THREE.Scene();
scene.background = new THREE.Color('#87ceeb');

const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

// Lighting
const ambientLight = new THREE.HemisphereLight(
  0xffffff,
  0x445544,
  2
);
scene.add(ambientLight);

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(10, 20, 10);
scene.add(sun);

// Ground
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(100, 100),
  new THREE.MeshStandardMaterial({ color: '#477d42' })
);

ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Grid
const grid = new THREE.GridHelper(100, 50, 0xffffff, 0x888888);
grid.position.y = 0.02;
scene.add(grid);

// Decorative objects
for (let i = 0; i < 20; i++) {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.MeshStandardMaterial({ color: '#806044' })
  );

  box.position.set(
    Math.random() * 70 - 35,
    1,
    Math.random() * 70 - 35
  );

  scene.add(box);
}

// Character creation
function createCharacter(color) {
  const character = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.4, 0.8, 4, 8),
    new THREE.MeshStandardMaterial({ color })
  );

  body.position.y = 1;
  character.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 16, 16),
    new THREE.MeshStandardMaterial({ color: '#ffe0bd' })
  );

  head.position.y = 1.9;
  character.add(head);

  scene.add(character);

  return character;
}

// Multiplayer players
const playerModels = new Map();

let myId = null;

socket.on('connect', () => {
  statusElement.textContent = 'Connected';
  statusElement.style.color = '#64e5a2';
});

socket.on('connect_error', () => {
  statusElement.textContent = 'Connection failed';
  statusElement.style.color = '#ff6464';
});

socket.on('server_full', () => {
  statusElement.textContent = 'Server is full!';
});

socket.on('init', (data) => {
  myId = data.id;
});

socket.on('state', (data) => {
  const players = data.players;

  playersElement.textContent = `Players: ${players.length}/8`;

  const activeIds = new Set();

  for (const player of players) {
    activeIds.add(player.id);

    if (!playerModels.has(player.id)) {
      const model = createCharacter(player.color);
      playerModels.set(player.id, model);
    }

    const model = playerModels.get(player.id);

    model.position.x = player.x;
    model.position.z = player.z;
  }

  for (const [id, model] of playerModels) {
    if (!activeIds.has(id)) {
      scene.remove(model);
      playerModels.delete(id);
    }
  }
});

// Keyboard controls
const keys = {};

window.addEventListener('keydown', (event) => {
  keys[event.key.toLowerCase()] = true;
});

window.addEventListener('keyup', (event) => {
  keys[event.key.toLowerCase()] = false;
});

function sendMovement() {
  let x = 0;
  let z = 0;

  if (keys['w'] || keys['arrowup']) z -= 1;
  if (keys['s'] || keys['arrowdown']) z += 1;
  if (keys['a'] || keys['arrowleft']) x -= 1;
  if (keys['d'] || keys['arrowright']) x += 1;

  const length = Math.hypot(x, z);

  if (length > 1) {
    x /= length;
    z /= length;
  }

  socket.emit('input', { x, z });
}

setInterval(sendMovement, 50);

// Camera
camera.position.set(0, 7, 10);
camera.lookAt(0, 0, 0);

// Animation loop
function animate() {
  requestAnimationFrame(animate);

  if (myId && playerModels.has(myId)) {
    const player = playerModels.get(myId);

    camera.position.x = player.position.x;
    camera.position.z = player.position.z + 10;

    camera.lookAt(
      player.position.x,
      1,
      player.position.z
    );
  }

  renderer.render(scene, camera);
}

animate();

// Window resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});
