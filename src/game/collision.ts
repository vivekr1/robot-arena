import { CONFIG } from './config';

export interface BoxCollider {
  kind: 'box';
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  walkable?: boolean;
}

export interface CylinderCollider {
  kind: 'cylinder';
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
}

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export type Collider = BoxCollider | CylinderCollider;

const colliders: Collider[] = [];
const walkableSurfaces: WalkableSurface[] = [];

export function clearColliders(): void {
  colliders.length = 0;
  walkableSurfaces.length = 0;
}

export function registerBoxCollider(
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  walkable = false
): void {
  colliders.push({ kind: 'box', minX, minY, minZ, maxX, maxY, maxZ, walkable });
  if (walkable) {
    walkableSurfaces.push({ minX, maxX, minZ, maxZ, topY: maxY });
  }
}

export function registerCylinderCollider(
  x: number,
  z: number,
  radius: number,
  minY: number,
  maxY: number
): void {
  colliders.push({ kind: 'cylinder', x, z, radius, minY, maxY });
}

export function registerWalkableSurface(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  topY: number
): void {
  walkableSurfaces.push({ minX, maxX, minZ, maxZ, topY });
}

/**
 * Returns the highest walkable floor Y under a circle of `radius` at (x, z)
 * that is reachable from `currentY + stepHeight`.
 */
export function getGroundHeight(
  x: number,
  z: number,
  radius: number,
  currentY: number,
  stepHeight: number
): number {
  let bestY = -Infinity;
  const maxReachableY = currentY + stepHeight;

  for (const s of walkableSurfaces) {
    if (s.topY > maxReachableY) continue;
    // Circle-vs-rect overlap so standing near a ledge keeps support
    const cx = Math.max(s.minX, Math.min(x, s.maxX));
    const cz = Math.max(s.minZ, Math.min(z, s.maxZ));
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz <= radius * radius * 0.85) {
      if (s.topY > bestY) {
        bestY = s.topY;
      }
    }
  }

  return bestY === -Infinity ? CONFIG.arena.poolDepth : bestY;
}

/**
 * Resolves horizontal circle-vs-colliders overlap for an entity whose feet are at `y`
 * with height `bodyHeight`, ignoring obstacles whose top is within `stepHeight` above `y`.
 * Also clamps to arena interior bounds.
 */
export function resolveHorizontalCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  bodyHeight: number,
  stepHeight: number
): { x: number; z: number; collided: boolean } {
  let outX = x;
  let outZ = z;
  let collided = false;

  const footCheckY = y + stepHeight;
  const headCheckY = y + bodyHeight;

  // Two relaxation passes keep corners clean and prevent tunneling between nearby boxes/pillars
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      if (c.maxY <= footCheckY || c.minY >= headCheckY) continue;

      if (c.kind === 'box') {
        const closestX = Math.max(c.minX, Math.min(outX, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(outZ, c.maxZ));
        const dx = outX - closestX;
        const dz = outZ - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          collided = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            outX += (dx / dist) * push;
            outZ += (dz / dist) * push;
          } else {
            // Center inside AABB: push out along nearest face
            const leftPen = outX - c.minX;
            const rightPen = c.maxX - outX;
            const frontPen = outZ - c.minZ;
            const backPen = c.maxZ - outZ;
            const minPen = Math.min(leftPen, rightPen, frontPen, backPen);
            if (minPen === leftPen) outX = c.minX - radius;
            else if (minPen === rightPen) outX = c.maxX + radius;
            else if (minPen === frontPen) outZ = c.minZ - radius;
            else outZ = c.maxZ + radius;
          }
        }
      } else {
        const dx = outX - c.x;
        const dz = outZ - c.z;
        const minDist = radius + c.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          collided = true;
          const dist = Math.sqrt(distSq);
          if (dist > 1e-6) {
            const push = minDist - dist;
            outX += (dx / dist) * push;
            outZ += (dz / dist) * push;
          } else {
            outX += minDist;
          }
        }
      }
    }

    // Hard clamp to arena walls
    const limit = CONFIG.arena.halfSize - radius;
    if (outX < -limit) { outX = -limit; collided = true; }
    if (outX > limit) { outX = limit; collided = true; }
    if (outZ < -limit) { outZ = -limit; collided = true; }
    if (outZ > limit) { outZ = limit; collided = true; }
  }

  return { x: outX, z: outZ, collided };
}

export function getColliderCount(): number {
  return colliders.length;
}
