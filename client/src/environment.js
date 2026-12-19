import * as THREE from 'three';
import { BUSH_POSITIONS, HOUSE_LAYOUTS, TREE_POSITIONS } from './world-layout.js';

const canvas = document.getElementById('game');

export const scene = new THREE.Scene();

scene.background = new THREE.Color(0x9bc9dc);
scene.fog = new THREE.Fog(0x9bc9dc, 85, 175);

// ========================================
// CAMERA
// ========================================

export const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.1,
  300
);

camera.position.set(0, 8, 12);

// ========================================
// RENDERER
// ========================================

export const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true
});

renderer.setSize(
  window.innerWidth,
  window.innerHeight
);

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 1.75)
);

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

// ========================================
// LIGHTING
// ========================================

const hemisphereLight = new THREE.HemisphereLight(
  0xeaf6ff,
  0x62523a,
  1.8
);

scene.add(hemisphereLight);

const sun = new THREE.DirectionalLight(
  0xffedcf,
  2.3
);

sun.position.set(-28, 48, 24);
sun.castShadow = true;

sun.shadow.mapSize.set(2048, 2048);

sun.shadow.camera.left = -70;
sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70;
sun.shadow.camera.bottom = -70;

sun.shadow.normalBias = 0.035;

scene.add(sun);

// ========================================
// MATERIAL CACHE
// ========================================

export const materials = {};

export function material(color, roughness = 0.95) {
  const key = `${color}_${roughness}`;

  if (!materials[key]) {
    materials[key] = new THREE.MeshStandardMaterial({
      color,
      roughness
    });
  }

  return materials[key];
}

// ========================================
// BASIC OBJECT HELPERS
// ========================================

export function box(
  parent,
  width,
  height,
  depth,
  color,
  x,
  y,
  z
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material(color)
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  parent.add(mesh);

  return mesh;
}

export function sphere(
  parent,
  radius,
  color,
  x,
  y,
  z,
  sx = 1,
  sy = 1,
  sz = 1
) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 14, 12),
    material(color)
  );

  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);

  mesh.castShadow = true;
  mesh.receiveShadow = true;

  parent.add(mesh);

  return mesh;
}

export function cylinder(
  parent,
  topRadius,
  bottomRadius,
  height,
  color,
  x,
  y,
  z,
  sides = 10
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      topRadius,
      bottomRadius,
      height,
      sides
    ),
    material(color)
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  parent.add(mesh);

  return mesh;
}

// ========================================
// GROUND PATCH
// ========================================

function groundPatch(
  width,
  depth,
  color,
  x,
  z,
  y = 0
) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    material(color)
  );

  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);

  mesh.receiveShadow = true;

  scene.add(mesh);

  return mesh;
}

// ========================================
// MAIN GROUND
// ========================================

groundPatch(
  140,
  140,
  '#789b55',
  0,
  0,
  -0.04
);

// ========================================
// VILLAGE CROSS ROAD
// ========================================

groundPatch(
  11,
  125,
  '#b88753',
  0,
  0,
  0.015
);

groundPatch(
  125,
  10,
  '#b88753',
  0,
  0,
  0.018
);

// Road side dirt

groundPatch(
  16,
  16,
  '#bd905e',
  0,
  0,
  0.02
);

// ========================================
// GRASS PATCHES
// ========================================

for (let i = 0; i < 45; i++) {
  const x = THREE.MathUtils.randFloat(-62, 62);
  const z = THREE.MathUtils.randFloat(-62, 62);

  if (Math.abs(x) < 8 || Math.abs(z) < 7) {
    continue;
  }

  groundPatch(
    THREE.MathUtils.randFloat(3, 9),
    THREE.MathUtils.randFloat(3, 9),
    i % 2 === 0 ? '#718f4d' : '#829e5b',
    x,
    z,
    0.002
  );
}

// ========================================
// RANDOM ROAD STONES
// ========================================

for (let i = 0; i < 240; i++) {
  const verticalRoad = Math.random() < 0.5;

  const x = verticalRoad
    ? THREE.MathUtils.randFloat(-4.8, 4.8)
    : THREE.MathUtils.randFloat(-58, 58);

  const z = verticalRoad
    ? THREE.MathUtils.randFloat(-58, 58)
    : THREE.MathUtils.randFloat(-4.5, 4.5);

  const stone = new THREE.Mesh(
    new THREE.DodecahedronGeometry(
      THREE.MathUtils.randFloat(0.035, 0.12),
      0
    ),
    material(
      Math.random() > 0.5
        ? '#d5b58a'
        : '#8e765e'
    )
  );

  stone.position.set(x, 0.045, z);
  stone.scale.y = 0.3;
  stone.rotation.y = Math.random() * Math.PI;

  scene.add(stone);
}

// ========================================
// SMALL DIRT PATCHES
// ========================================

for (let i = 0; i < 35; i++) {
  const x = THREE.MathUtils.randFloat(-55, 55);
  const z = THREE.MathUtils.randFloat(-55, 55);

  if (Math.abs(x) < 7 || Math.abs(z) < 6) {
    continue;
  }

  groundPatch(
    THREE.MathUtils.randFloat(1, 3),
    THREE.MathUtils.randFloat(1, 2),
    '#9b875d',
    x,
    z,
    0.008
  );
}

console.log('Village ground and roads loaded');

// ========================================
// PART 2 - HOUSE SYSTEM
// OPEN DOORS + INTERIOR + COLLISION DATA
// ========================================

export const houseAreas = [];
export const houseInteriors = [];
export const houseColliders = [];

function makeHouse(
  x,
  z,
  wallColor = '#c9a77e',
  roofColor = '#914634',
  rotation = 0,
  scale = 1
) {
  const group = new THREE.Group();

  const width = 8 * scale;
  const depth = 7 * scale;
  const height = 3.4 * scale;
  const wall = 0.3 * scale;
  const doorWidth = 1.9 * scale;
  const doorHeight = 2.35 * scale;

  const halfW = width / 2;
  const halfD = depth / 2;

  // ------------------------------------
  // FLOOR
  // ------------------------------------

  box(
    group,
    width,
    0.2 * scale,
    depth,
    '#a88760',
    0,
    0.1 * scale,
    0
  );

  // ------------------------------------
  // BACK WALL
  // ------------------------------------

  box(
    group,
    width,
    height,
    wall,
    wallColor,
    0,
    height / 2,
    -halfD
  );

  // ------------------------------------
  // LEFT AND RIGHT WALLS
  // ------------------------------------

  for (const side of [-1, 1]) {
    box(
      group,
      wall,
      height,
      depth,
      wallColor,
      side * halfW,
      height / 2,
      0
    );
  }

  // ------------------------------------
  // FRONT WALL WITH REAL DOOR OPENING
  // ------------------------------------

  const sideWidth = (width - doorWidth) / 2;

  box(
    group,
    sideWidth,
    height,
    wall,
    wallColor,
    -(doorWidth / 2 + sideWidth / 2),
    height / 2,
    halfD
  );

  box(
    group,
    sideWidth,
    height,
    wall,
    wallColor,
    doorWidth / 2 + sideWidth / 2,
    height / 2,
    halfD
  );

  // Wall above the doorway
  box(
    group,
    doorWidth,
    height - doorHeight,
    wall,
    wallColor,
    0,
    doorHeight + (height - doorHeight) / 2,
    halfD
  );

  // ------------------------------------
  // DOOR FRAME - NO DOOR PANEL
  // ------------------------------------

  for (const side of [-1, 1]) {
    box(
      group,
      0.12 * scale,
      doorHeight,
      0.16 * scale,
      '#68432b',
      side * (doorWidth / 2),
      doorHeight / 2,
      halfD + 0.04 * scale
    );
  }

  box(
    group,
    doorWidth + 0.2 * scale,
    0.14 * scale,
    0.16 * scale,
    '#68432b',
    0,
    doorHeight,
    halfD + 0.04 * scale
  );

  // ------------------------------------
  // ROOF
  // ------------------------------------

  const roofLeft = box(
    group,
    width * 0.58,
    0.25 * scale,
    depth + 0.8 * scale,
    roofColor,
    -width * 0.23,
    height + 0.75 * scale,
    0
  );

  roofLeft.rotation.z = 0.32;

  const roofRight = box(
    group,
    width * 0.58,
    0.25 * scale,
    depth + 0.8 * scale,
    roofColor,
    width * 0.23,
    height + 0.75 * scale,
    0
  );

  roofRight.rotation.z = -0.32;

  // Roof ridge
  box(
    group,
    0.22 * scale,
    0.22 * scale,
    depth + 1 * scale,
    '#593528',
    0,
    height + 1.55 * scale,
    0
  );

  // ------------------------------------
  // WINDOWS
  // ------------------------------------

  for (const side of [-1, 1]) {
    box(
      group,
      0.12 * scale,
      1.05 * scale,
      1.25 * scale,
      '#49372a',
      side * (halfW + 0.02 * scale),
      2.15 * scale,
      0
    );

    box(
      group,
      0.14 * scale,
      0.08 * scale,
      1.35 * scale,
      '#e5d1a9',
      side * (halfW + 0.1 * scale),
      2.15 * scale,
      0
    );
  }

  // ------------------------------------
  // INTERIOR GROUP
  // ------------------------------------

  const interior = new THREE.Group();

  // Interior floor
  box(
    interior,
    width - 0.7 * scale,
    0.06 * scale,
    depth - 0.7 * scale,
    '#b38b5e',
    0,
    0.22 * scale,
    0
  );

  // Interior ceiling beams
  for (const beamZ of [-2.5, 0, 2.5]) {
    box(
      interior,
      width - 0.5 * scale,
      0.12 * scale,
      0.14 * scale,
      '#67452d',
      0,
      height - 0.15 * scale,
      beamZ * scale
    );
  }

  // Bed
  box(
    interior,
    2.1 * scale,
    0.35 * scale,
    1.35 * scale,
    '#76513a',
    -2.1 * scale,
    0.48 * scale,
    -1.5 * scale
  );

  box(
    interior,
    1.95 * scale,
    0.16 * scale,
    1.2 * scale,
    '#d9c4a0',
    -2.1 * scale,
    0.73 * scale,
    -1.5 * scale
  );

  box(
    interior,
    0.65 * scale,
    0.16 * scale,
    0.55 * scale,
    '#eee0c8',
    -2.1 * scale,
    0.88 * scale,
    -1.75 * scale
  );

  // Table
  box(
    interior,
    1.5 * scale,
    0.15 * scale,
    1.0 * scale,
    '#754b2d',
    2.0 * scale,
    1.0 * scale,
    -1.7 * scale
  );

  for (const tx of [-0.55, 0.55]) {
    for (const tz of [-0.35, 0.35]) {
      box(
        interior,
        0.12 * scale,
        0.9 * scale,
        0.12 * scale,
        '#63432c',
        2.0 * scale + tx * scale,
        0.48 * scale,
        -1.7 * scale + tz * scale
      );
    }
  }

  // Small storage cabinet
  box(
    interior,
    1.0 * scale,
    1.5 * scale,
    0.55 * scale,
    '#805637',
    2.8 * scale,
    0.95 * scale,
    -2.7 * scale
  );

  // Interior lamp
  sphere(
    interior,
    0.16 * scale,
    '#f6d88c',
    0,
    height - 0.5 * scale,
    0
  );

  interior.position.set(x, 0, z);
  interior.rotation.y = rotation;

  // Interior starts hidden.
  // Part 7 will show it when the player enters.
  interior.visible = false;

  scene.add(interior);
  houseInteriors.push(interior);

  // ------------------------------------
  // HOUSE POSITION
  // ------------------------------------

  group.position.set(x, 0, z);
  group.rotation.y = rotation;

  scene.add(group);

  // ------------------------------------
  // HOUSE COLLISION / ENTRY INFORMATION
  // ------------------------------------

  houseAreas.push({
    x,
    z,
    width,
    depth,
    rotation,
    doorWidth,
    doorHeight,
    scale,
    interior,
    group
  });

  houseColliders.push({
    x,
    z,
    width,
    depth,
    rotation,
    doorWidth,
    wallThickness: wall
  });

  return group;
}

// ========================================
// All client and server house collision uses this shared village layout.
for (const house of HOUSE_LAYOUTS) {
  makeHouse(
    house.x,
    house.z,
    house.wallColor,
    house.roofColor,
    house.rotation,
    house.scale
  );
}

console.log('House system loaded:', houseAreas.length, 'houses');

// ========================================
// PART 3 - VILLAGE VEGETATION
// TREES, BUSHES AND GRASS
// ========================================

// Solid vegetation objects for collision.
// Part 7 will use these positions.

export const solidObstacles = [];

function addObstacle(x, z, radius, type = 'vegetation') {
  solidObstacles.push({
    x,
    z,
    radius,
    type
  });
}

// ========================================
// BUSH MODEL
// ========================================

function makeBush(x, z, scale = 1) {
  const group = new THREE.Group();

  const shades = [
    '#365f32',
    '#47743b',
    '#527f42',
    '#416b36'
  ];

  const parts = [
    [-0.35, 0.45, 0, 0.65],
    [0.35, 0.48, 0.05, 0.7],
    [0, 0.65, -0.25, 0.75],
    [0, 0.42, 0.3, 0.62]
  ];

  for (let i = 0; i < parts.length; i++) {
    const [px, py, pz, size] = parts[i];

    const leaf = sphere(
      group,
      size,
      shades[i],
      px,
      py,
      pz,
      1,
      0.8,
      1
    );

    leaf.castShadow = true;
  }

  group.position.set(x, 0, z);
  group.scale.setScalar(scale);

  scene.add(group);

  addObstacle(x, z, 0.85 * scale, 'bush');

  return group;
}

// ========================================
// BUSH PLACEMENTS
// ========================================

export const bushPositions = BUSH_POSITIONS;

for (let i = 0; i < bushPositions.length; i++) {
  const [x, z] = bushPositions[i];

  makeBush(
    x,
    z,
    0.8 + Math.random() * 0.35
  );
}

// ========================================
// GRASS PLACEMENTS
// ========================================

const grassTufts = [];

for (let i = 0; i < 450; i++) {
  const x = THREE.MathUtils.randFloat(-57, 57);
  const z = THREE.MathUtils.randFloat(-57, 57);

  // Keep main roads clear
  if (Math.abs(x) < 7 || Math.abs(z) < 6) {
    continue;
  }

  // Avoid placing grass inside houses
  const nearHouse = houseAreas.some(h => {
    const dx = x - h.x;
    const dz = z - h.z;

    return (
      Math.abs(dx) < h.width / 2 + 1 &&
      Math.abs(dz) < h.depth / 2 + 1
    );
  });

  if (nearHouse) continue;

  grassTufts.push({
    x,
    z,
    scale: THREE.MathUtils.randFloat(0.65, 1.15)
  });
}

const grassColors = ['#547b36', '#668b3d', '#789c48', '#496c32'];
const grassBladeGeometry = new THREE.ConeGeometry(0.075, 1, 5);
const grassMeshes = Array.from({ length: 5 }, (_, index) => {
  const mesh = new THREE.InstancedMesh(
    grassBladeGeometry,
    material(grassColors[index % grassColors.length]),
    grassTufts.length
  );
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
});

const grassBlade = new THREE.Object3D();
for (let tuftIndex = 0; tuftIndex < grassTufts.length; tuftIndex++) {
  const tuft = grassTufts[tuftIndex];

  for (let bladeIndex = 0; bladeIndex < grassMeshes.length; bladeIndex++) {
    const height = THREE.MathUtils.randFloat(0.45, 0.8) * tuft.scale;
    grassBlade.position.set(
      tuft.x + THREE.MathUtils.randFloat(-0.18, 0.18) * tuft.scale,
      THREE.MathUtils.randFloat(0.22, 0.4) * tuft.scale,
      tuft.z + THREE.MathUtils.randFloat(-0.18, 0.18) * tuft.scale
    );
    grassBlade.rotation.set(
      THREE.MathUtils.randFloat(-0.25, 0.25),
      0,
      THREE.MathUtils.randFloat(-0.3, 0.3)
    );
    grassBlade.scale.set(tuft.scale, height, tuft.scale);
    grassBlade.updateMatrix();
    grassMeshes[bladeIndex].setMatrixAt(tuftIndex, grassBlade.matrix);
  }
}

// ========================================
// TREE MODEL
// ========================================

function makeTree(x, z, scale = 1) {
  const group = new THREE.Group();

  // Trunk
  cylinder(
    group,
    0.22 * scale,
    0.32 * scale,
    2.8 * scale,
    '#65432c',
    0,
    1.4 * scale,
    0,
    8
  );

  // Main canopy
  sphere(
    group,
    1.45 * scale,
    '#416d38',
    0,
    3.4 * scale,
    0,
    1.05,
    1.15,
    1.05
  );

  // Additional foliage
  sphere(
    group,
    1.0 * scale,
    '#527e40',
    -0.75 * scale,
    3.05 * scale,
    0.15 * scale
  );

  sphere(
    group,
    1.05 * scale,
    '#365f32',
    0.7 * scale,
    3.1 * scale,
    -0.15 * scale
  );

  sphere(
    group,
    0.9 * scale,
    '#608a45',
    0.05 * scale,
    4.15 * scale,
    0
  );

  group.position.set(x, 0, z);

  scene.add(group);

  addObstacle(
    x,
    z,
    0.75 * scale,
    'tree'
  );

  return group;
}

// ========================================
// TREE PLACEMENTS
// ========================================

export const treePositions = TREE_POSITIONS;

for (const [x, z, scale] of treePositions) {
  makeTree(x, z, scale);
}

console.log(
  'Village vegetation loaded:',
  bushPositions.length,
  'bushes,',
  treePositions.length,
  'trees'
);

// ========================================
// PART 4 - VILLAGE DETAILS AND ANIMALS
// ========================================

// ========================================
// HAYSTACKS
// ========================================

function makeHaystack(x, z, size = 1) {
  const hay = new THREE.Mesh(
    new THREE.ConeGeometry(1.5 * size, 2.2 * size, 12),
    material('#b68a3d')
  );

  hay.position.set(x, 1.1 * size, z);
  hay.castShadow = true;
  hay.receiveShadow = true;

  scene.add(hay);

  cylinder(
    scene,
    0.12 * size,
    0.12 * size,
    2.5 * size,
    '#80603c',
    x + 1.2 * size,
    0.5 * size,
    z + 0.5 * size,
    7
  );
}

makeHaystack(-29, 8, 1);
makeHaystack(29, 8, 1.1);
makeHaystack(-43, 13, 0.8);

// ========================================
// SMALL VILLAGE FENCES
// These are existing local fences.
// The unwanted central fence will not
// be added here.
// ========================================

function makeFence(x, z, length = 7, alongX = true) {
  const group = new THREE.Group();

  const spacing = 1.1;
  const totalLength = length * spacing;

  // Fence posts
  for (let i = 0; i <= length; i++) {
    const px = alongX ? i * spacing : 0;
    const pz = alongX ? 0 : i * spacing;

    box(
      group,
      0.14,
      1.15,
      0.14,
      '#69472d',
      px,
      0.57,
      pz
    );
  }

  // Two horizontal rails
  for (const y of [0.42, 0.9]) {
    box(
      group,
      alongX ? totalLength : 0.14,
      0.13,
      alongX ? 0.14 : totalLength,
      '#9b7045',
      alongX ? totalLength / 2 : 0,
      y,
      alongX ? 0 : totalLength / 2
    );
  }

  group.position.set(x, 0, z);

  scene.add(group);

  return group;
}

// Existing small village fences
makeFence(-45, 16, 9, true);
makeFence(34, -17, 8, false);
makeFence(-44, -27, 8, false);
makeFence(28, 34, 9, true);
makeFence(-10, 39, 8, true);

// ========================================
// VILLAGE WELL
// ========================================

cylinder(
  scene,
  1.35,
  1.5,
  1.1,
  '#8d887c',
  13,
  0.55,
  9,
  16
);

cylinder(
  scene,
  0.98,
  0.98,
  0.08,
  '#243b42',
  13,
  1.13,
  9,
  16
);

for (const x of [11.8, 14.2]) {
  box(
    scene,
    0.18,
    3.2,
    0.18,
    '#69472d',
    x,
    1.6,
    9
  );
}

box(
  scene,
  2.8,
  0.16,
  0.18,
  '#69472d',
  13,
  3.2,
  9
);

// ========================================
// HAND PUMP
// ========================================

box(
  scene,
  0.38,
  1.7,
  0.38,
  '#477b9a',
  26,
  0.85,
  11
);

box(
  scene,
  1.4,
  0.14,
  0.14,
  '#477b9a',
  26,
  1.65,
  11
);

box(
  scene,
  0.14,
  0.8,
  0.14,
  '#477b9a',
  26.6,
  1.25,
  11
);

// ========================================
// FARM FIELDS
// ========================================

function makeFarm(x, z) {
  groundPatch(
    13,
    10,
    '#765d36',
    x,
    z,
    0.02
  );

  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 9; col++) {
      const crop = new THREE.Group();

      cylinder(
        crop,
        0.025,
        0.035,
        0.7,
        '#557b35',
        0,
        0.35,
        0,
        5
      );

      const leaf1 = box(
        crop,
        0.06,
        0.42,
        0.06,
        '#6c963d',
        -0.12,
        0.38,
        0
      );

      leaf1.rotation.z = -0.55;

      const leaf2 = box(
        crop,
        0.06,
        0.42,
        0.06,
        '#7b9e43',
        0.12,
        0.48,
        0
      );

      leaf2.rotation.z = 0.55;

      crop.position.set(
        x - 5.5 + col * 1.35,
        0,
        z - 4 + row * 1.55
      );

      scene.add(crop);
    }
  }
}

makeFarm(-43, -37);
makeFarm(43, 37);
makeFarm(-44, 43);

// ========================================
// COW MODEL
// ========================================

function makeCow(x, z) {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.95, 0.78),
    material('#e7e1d4')
  );

  body.position.y = 1.0;
  body.castShadow = true;
  group.add(body);

  sphere(
    group,
    0.43,
    '#e7e1d4',
    0.88,
    1.28,
    0.02
  );

  sphere(
    group,
    0.18,
    '#d39a82',
    1.18,
    1.18,
    0.04,
    1,
    0.65,
    0.8
  );

  // Horns
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.35, 6),
      material('#d8c8a5')
    );

    horn.position.set(0.82, 1.68, side * 0.19);
    horn.rotation.z = -0.4;

    group.add(horn);
  }

  // Eyes
  for (const side of [-1, 1]) {
    sphere(
      group,
      0.045,
      '#24201c',
      1.17,
      1.42,
      side * 0.13
    );
  }

  const legs = [];

  for (const lx of [-0.52, 0.48]) {
    for (const lz of [-0.23, 0.23]) {
      legs.push(
        cylinder(
          group,
          0.07,
          0.09,
          0.65,
          '#5b4938',
          lx,
          0.34,
          lz,
          7
        )
      );
    }
  }

  const tail = cylinder(
    group,
    0.035,
    0.025,
    0.9,
    '#493b2d',
    -0.9,
    1.0,
    0,
    6
  );

  tail.rotation.z = 0.4;

  group.position.set(x, 0, z);

  scene.add(group);

  return { group, legs, tail };
}

// ========================================
// GOAT MODEL
// ========================================

function makeGoat(x, z) {
  const group = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.34, 0.55, 3, 7),
    material('#ded5c4')
  );

  body.rotation.z = Math.PI / 2;
  body.position.y = 0.82;
  body.castShadow = true;

  group.add(body);

  sphere(
    group,
    0.25,
    '#ded5c4',
    0.52,
    1.12,
    0
  );

  sphere(
    group,
    0.045,
    '#2b2925',
    0.64,
    1.16,
    0.2
  );

  // Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.35, 6),
      material('#bcae98')
    );

    ear.position.set(0.48, 1.4, side * 0.23);
    ear.rotation.z = 0.5;

    group.add(ear);
  }

  const beard = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.24, 6),
    material('#8b775f')
  );

  beard.position.set(0.58, 0.91, 0);
  beard.rotation.z = Math.PI;

  group.add(beard);

  const legs = [];

  for (const lx of [-0.28, 0.28]) {
    for (const lz of [-0.16, 0.16]) {
      legs.push(
        cylinder(
          group,
          0.045,
          0.055,
          0.58,
          '#6c5a48',
          lx,
          0.29,
          lz,
          6
        )
      );
    }
  }

  group.position.set(x, 0, z);

  scene.add(group);

  return { group, legs };
}

// ========================================
// CHICKEN MODEL
// ========================================

function makeChicken(x, z) {
  const group = new THREE.Group();

  sphere(
    group,
    0.32,
    '#b98a45',
    0,
    0.48,
    0,
    1,
    0.9,
    1.15
  );

  sphere(
    group,
    0.19,
    '#c69b57',
    0.2,
    0.76,
    0.02
  );

  sphere(
    group,
    0.045,
    '#211d19',
    0.29,
    0.8,
    0.16
  );

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.18, 5),
    material('#d68b32')
  );

  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.42, 0.72, 0.02);

  group.add(beak);

  sphere(
    group,
    0.09,
    '#a9362e',
    0.17,
    0.96,
    0
  );

  const legs = [];

  for (const lx of [-0.12, 0.14]) {
    legs.push(
      cylinder(
        group,
        0.025,
        0.03,
        0.28,
        '#b87935',
        lx,
        0.14,
        0,
        5
      )
    );
  }

  group.position.set(x, 0, z);

  scene.add(group);

  return { group, legs };
}

// ========================================
// ANIMAL MOVEMENT DATA
// ========================================

function addAnimal(model, x, z, radius, speed, phase) {
  return {
    model,
    center: new THREE.Vector3(x, 0, z),
    radius,
    speed,
    phase
  };
}

export const animals = [
  addAnimal(makeCow(-25, 26), -25, 26, 4.5, 0.22, 0),
  addAnimal(makeCow(27, -29), 27, -29, 4, 0.18, 2),
  addAnimal(makeGoat(-35, -12), -35, -12, 3.5, 0.32, 1),
  addAnimal(makeGoat(35, 13), 35, 13, 3, 0.28, 3),
  addAnimal(makeChicken(-8, 32), -8, 32, 3, 0.42, 0.5),
  addAnimal(makeChicken(8, -33), 8, -33, 3, 0.38, 2.5)
];

console.log('Village details and animals loaded');
