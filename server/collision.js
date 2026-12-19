import {
  BUSH_POSITIONS,
  HOUSE_LAYOUTS,
  TREE_POSITIONS
} from '../client/src/world-layout.js';

export const WORLD_BOUNDARY = 59;
export const PLAYER_RADIUS = 0.42;
export const BUSH_HIDE_RADIUS = 1.9;
export const HOUSE_HIDE_RADIUS = 0.85;

const SOLID_OBSTACLES = [
  ...BUSH_POSITIONS.map(([x, z]) => ({ x, z, radius: 0.85 })),
  ...TREE_POSITIONS.map(([x, z, scale]) => ({
    x,
    z,
    radius: 0.75 * scale
  }))
];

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

export function isNearHouseDoor(x, z, houseIndex, distance = 2.5) {
  const house = HOUSE_LAYOUTS[houseIndex];
  if (!house) return false;

  const local = worldToHouseLocal(x, z, house);
  return (
    Math.abs(local.x) <= house.doorWidth / 2 + PLAYER_RADIUS &&
    local.z >= house.depth / 2 - PLAYER_RADIUS &&
    Math.hypot(local.x, local.z - house.depth / 2) <= distance
  );
}

export function canHideAt(x, z, houseIndex = null) {
  if (Number.isInteger(houseIndex) && canMoveTo(x, z, houseIndex)) return true;

  return BUSH_POSITIONS.some(([bushX, bushZ]) =>
    Math.hypot(x - bushX, z - bushZ) <= BUSH_HIDE_RADIUS
  );
}

export function canMoveTo(x, z, houseIndex = null) {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    Math.abs(x) > WORLD_BOUNDARY ||
    Math.abs(z) > WORLD_BOUNDARY
  ) {
    return false;
  }

  if (Number.isInteger(houseIndex)) {
    const house = HOUSE_LAYOUTS[houseIndex];
    if (!house) return false;
    const local = worldToHouseLocal(x, z, house);
    return (
      Math.abs(local.x) <= house.width / 2 - PLAYER_RADIUS &&
      Math.abs(local.z) <= house.depth / 2 - PLAYER_RADIUS
    );
  }

  for (const obstacle of SOLID_OBSTACLES) {
    if (
      Math.hypot(x - obstacle.x, z - obstacle.z) <
      PLAYER_RADIUS + obstacle.radius
    ) {
      return false;
    }
  }

  for (const house of HOUSE_LAYOUTS) {
    const local = worldToHouseLocal(x, z, house);
    const halfWidth = house.width / 2;
    const halfDepth = house.depth / 2;
    const insideX =
      Math.abs(local.x) < halfWidth + PLAYER_RADIUS;
    const insideZ =
      Math.abs(local.z) < halfDepth + PLAYER_RADIUS;

    if (!insideX || !insideZ) continue;

    const atFrontWall = local.z > halfDepth - PLAYER_RADIUS;
    const insideDoor = Math.abs(local.x) < house.doorWidth / 2 - 0.08;
    if (atFrontWall && insideDoor) continue;
    return false;
  }

  return true;
}

export function getHouseInteriorPosition(houseIndex) {
  const house = HOUSE_LAYOUTS[houseIndex];
  if (!house) return null;

  const localZ = house.depth / 2 - 1.3;
  const cos = Math.cos(house.rotation);
  const sin = Math.sin(house.rotation);

  return {
    x: house.x + sin * localZ,
    z: house.z + cos * localZ
  };
}

export function getHouseExteriorPosition(houseIndex) {
  const house = HOUSE_LAYOUTS[houseIndex];
  if (!house) return null;

  const localZ = house.depth / 2 + 1.8;
  const cos = Math.cos(house.rotation);
  const sin = Math.sin(house.rotation);

  return {
    x: house.x + sin * localZ,
    z: house.z + cos * localZ
  };
}

export function constrainToHouse(x, z, houseIndex) {
  const house = HOUSE_LAYOUTS[houseIndex];
  if (!house) return null;

  const local = worldToHouseLocal(x, z, house);
  local.x = Math.max(
    -house.width / 2 + PLAYER_RADIUS,
    Math.min(house.width / 2 - PLAYER_RADIUS, local.x)
  );
  local.z = Math.max(
    -house.depth / 2 + PLAYER_RADIUS,
    Math.min(house.depth / 2 - PLAYER_RADIUS, local.z)
  );

  return {
    x: house.x + Math.cos(house.rotation) * local.x +
      Math.sin(house.rotation) * local.z,
    z: house.z - Math.sin(house.rotation) * local.x +
      Math.cos(house.rotation) * local.z
  };
}
