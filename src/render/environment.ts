import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CONFIG } from '../game/config';
import {
  clearColliders,
  registerBoxCollider,
  registerCylinderCollider,
  registerWalkableSurface,
} from '../game/collision';
import { registry } from './registry';
import { loadTexture } from './textures';

export interface EnvironmentLighting {
  setLightLevel: (level: number) => void;
}

/**
 * Builds the 50x50 abandoned indoor pool complex using shared geometries/materials
 * from Registry and verified PNG textures from public/assets/textures/PNG/.
 */
export function buildEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  collidables: THREE.Object3D[]
): EnvironmentLighting {
  clearColliders();
  collidables.length = 0;

  // Subtle IBL so PBR concrete/metal/robot/pistol surfaces read cleanly in dim fog
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.28;
  pmrem.dispose();

  // Liminal indoor pool lighting: cool damp ambient + overhead fluorescent pools
  const hemi = new THREE.HemisphereLight(0x7c9aa6, 0x1a262c, 0.58);
  scene.add(hemi);

  const dir = new THREE.DirectionalLight(0xcde2e8, 0.48);
  dir.position.set(10, 14, -8);
  scene.add(dir);

  const poolLight = new THREE.PointLight(0x69b3b8, 7.5, 28, 1.5);
  poolLight.position.set(0, 4.3, 0);
  scene.add(poolLight);

  const wingLights: THREE.PointLight[] = [];
  const wingLightCoords: ReadonlyArray<readonly [number, number]> = [
    [0, -12],
    [0, 12],
    [-12, 0],
    [12, 0],
  ];
  for (const [lx, lz] of wingLightCoords) {
    const wingLight = new THREE.PointLight(0xa7c7c2, 5.0, 24, 1.55);
    wingLight.position.set(lx, 4.3, lz);
    scene.add(wingLight);
    wingLights.push(wingLight);
  }

  // Materials (all cached in registry)
  const deckNSMat = registry.getMaterial('env-deck-ns', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles.png', 25, 8.5),
    roughness: 0.78,
    metalness: 0.06,
  }));
  const deckEWMat = registry.getMaterial('env-deck-ew', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles.png', 8.5, 8),
    roughness: 0.78,
    metalness: 0.06,
  }));
  const deckLineNSMat = registry.getMaterial('env-deck-line-ns', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles_line_broken.png', 1, 8),
    roughness: 0.75,
    metalness: 0.06,
  }));
  const deckLineEWMat = registry.getMaterial('env-deck-line-ew', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles_line_broken.png', 8, 1),
    roughness: 0.75,
    metalness: 0.06,
  }));
  const rimNoDivingNSMat = registry.getMaterial('env-rim-nodiving-ns', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles_no_diving.png', 6, 1),
    roughness: 0.72,
    metalness: 0.06,
  }));
  const rimNoDivingEWMat = registry.getMaterial('env-rim-nodiving-ew', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles_no_diving.png', 1, 14),
    roughness: 0.72,
    metalness: 0.06,
  }));
  const platformMat = registry.getMaterial('env-platform', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles_small_pattern_broken.png', 2, 2),
    roughness: 0.76,
    metalness: 0.06,
  }));
  const poolFloorMat = registry.getMaterial('env-pool-floor', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_tiles_broken.png', 8, 8),
    color: 0xb8cfd2,
    roughness: 0.68,
    metalness: 0.08,
  }));
  const poolWallMat = registry.getMaterial('env-pool-wall', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_wall_uneven_dirt.png', 6, 1),
    roughness: 0.75,
    metalness: 0.05,
  }));
  const poolCopingMat = registry.getMaterial('env-pool-coping', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_side_vent.png', 6, 1),
    roughness: 0.72,
    metalness: 0.06,
  }));
  const waterMat = registry.getMaterial('env-pool-water', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_water_tiles_vent.png', 8, 8),
    color: 0x4f9ca3,
    transparent: true,
    opacity: 0.44,
    roughness: 0.18,
    metalness: 0.15,
    depthWrite: false,
  }));
  const wallMat = registry.getMaterial('env-wall-concrete', () => new THREE.MeshStandardMaterial({
    map: loadTexture('wall_concrete_dirt.png', 16, 1.8),
    roughness: 0.9,
    metalness: 0.04,
  }));
  const wallTrimMat = registry.getMaterial('env-wall-trim', () => new THREE.MeshStandardMaterial({
    map: loadTexture('wall_blue_stripes_damaged.png', 16, 0.5),
    roughness: 0.8,
    metalness: 0.08,
  }));
  const partitionMat = registry.getMaterial('env-partition-wall', () => new THREE.MeshStandardMaterial({
    map: loadTexture('wall_blue_panel.png', 4, 1.5),
    roughness: 0.78,
    metalness: 0.08,
  }));
  const pillarMat = registry.getMaterial('env-pillar', () => new THREE.MeshStandardMaterial({
    map: loadTexture('pool_wall.png', 2, 2.5),
    roughness: 0.82,
    metalness: 0.05,
  }));
  const crateBoltsMat = registry.getMaterial('env-crate', () => new THREE.MeshStandardMaterial({
    map: loadTexture('metal_structure_bolts.png', 1, 1),
    roughness: 0.52,
    metalness: 0.45,
  }));
  const cratePlainMat = registry.getMaterial('env-crate-plain', () => new THREE.MeshStandardMaterial({
    map: loadTexture('metal_structure.png', 1, 1),
    roughness: 0.48,
    metalness: 0.5,
  }));
  const ceilingDarkMat = registry.getMaterial('env-ceiling-dark', () => new THREE.MeshStandardMaterial({
    map: loadTexture('ceiling_medium.png', 4, 4),
    roughness: 0.92,
    metalness: 0.05,
  }));
  const ceilingVentMat = registry.getMaterial('env-ceiling-vent', () => new THREE.MeshStandardMaterial({
    map: loadTexture('ceiling_medium_vent.png', 2, 2),
    roughness: 0.88,
    metalness: 0.12,
  }));
  const ceilingOpenMat = registry.getMaterial('env-ceiling-open', () => new THREE.MeshStandardMaterial({
    map: loadTexture('ceiling_medium_open.png', 2, 2),
    roughness: 0.9,
    metalness: 0.08,
  }));
  const ceilingLightOnMat = registry.getMaterial('env-ceiling-on', () => new THREE.MeshStandardMaterial({
    map: loadTexture('ceiling_medium_light_on.png', 2, 2),
    emissive: new THREE.Color(0x88b4b8),
    emissiveMap: loadTexture('ceiling_medium_light_on.png', 2, 2),
    emissiveIntensity: 0.65,
    roughness: 0.6,
  }));
  const ceilingLightOffMat = registry.getMaterial('env-ceiling-off', () => new THREE.MeshStandardMaterial({
    map: loadTexture('ceiling_medium_light_off.png', 2, 2),
    roughness: 0.85,
  }));

  const { halfSize, wallHeight, wallThickness, poolHalfSize, poolDepth, poolWaterY, stepHalfWidth, stepDepth } = CONFIG.arena;
  const fullSpan = halfSize * 2;
  const deckStripWidth = halfSize - poolHalfSize; // 17m

  // 1. Deck floor slabs around the 16x16 central pool
  const deckNSGeo = registry.getGeometry('env-deck-ns-geo', () => new THREE.PlaneGeometry(fullSpan, deckStripWidth));
  const deckEWGeo = registry.getGeometry('env-deck-ew-geo', () => new THREE.PlaneGeometry(deckStripWidth, poolHalfSize * 2));

  const northDeck = new THREE.Mesh(deckNSGeo, deckNSMat);
  northDeck.rotation.x = -Math.PI / 2;
  northDeck.position.set(0, 0, -(poolHalfSize + deckStripWidth / 2));
  scene.add(northDeck);
  collidables.push(northDeck);
  registerWalkableSurface(-halfSize, halfSize, -halfSize, -poolHalfSize, 0);

  const southDeck = new THREE.Mesh(deckNSGeo, deckNSMat);
  southDeck.rotation.x = -Math.PI / 2;
  southDeck.position.set(0, 0, poolHalfSize + deckStripWidth / 2);
  scene.add(southDeck);
  collidables.push(southDeck);
  registerWalkableSurface(-halfSize, halfSize, poolHalfSize, halfSize, 0);

  const westDeck = new THREE.Mesh(deckEWGeo, deckEWMat);
  westDeck.rotation.x = -Math.PI / 2;
  westDeck.position.set(-(poolHalfSize + deckStripWidth / 2), 0, 0);
  scene.add(westDeck);
  collidables.push(westDeck);
  registerWalkableSurface(-halfSize, -poolHalfSize, -poolHalfSize, poolHalfSize, 0);

  const eastDeck = new THREE.Mesh(deckEWGeo, deckEWMat);
  eastDeck.rotation.x = -Math.PI / 2;
  eastDeck.position.set(poolHalfSize + deckStripWidth / 2, 0, 0);
  scene.add(eastDeck);
  collidables.push(eastDeck);
  registerWalkableSurface(poolHalfSize, halfSize, -poolHalfSize, poolHalfSize, 0);

  // Deck walkway guide lines & "no diving" pool coping border (visual trim flush above deck)
  const laneNSGeo = registry.getGeometry('env-lane-ns-geo', () => new THREE.PlaneGeometry(1.4, deckStripWidth - 1.2));
  const laneEWGeo = registry.getGeometry('env-lane-ew-geo', () => new THREE.PlaneGeometry(deckStripWidth - 1.2, 1.4));
  for (const side of [-1, 1]) {
    const laneNS = new THREE.Mesh(laneNSGeo, deckLineNSMat);
    laneNS.rotation.x = -Math.PI / 2;
    laneNS.position.set(0, 0.003, side * (poolHalfSize + deckStripWidth / 2));
    scene.add(laneNS);

    const laneEW = new THREE.Mesh(laneEWGeo, deckLineEWMat);
    laneEW.rotation.x = -Math.PI / 2;
    laneEW.position.set(side * (poolHalfSize + deckStripWidth / 2), 0.003, 0);
    scene.add(laneEW);
  }

  const rimWidth = 0.75;
  const rimSegLen = poolHalfSize - stepHalfWidth; // 5.5m each side of stairs
  const rimNSGeo = registry.getGeometry('env-rim-ns-geo', () => new THREE.PlaneGeometry(rimSegLen, rimWidth));
  const rimEWGeo = registry.getGeometry('env-rim-ew-geo', () => new THREE.PlaneGeometry(rimWidth, poolHalfSize * 2 + rimWidth * 2));
  for (const side of [-1, 1]) {
    const rimEW = new THREE.Mesh(rimEWGeo, rimNoDivingEWMat);
    rimEW.rotation.x = -Math.PI / 2;
    rimEW.position.set(side * (poolHalfSize + rimWidth / 2), 0.004, 0);
    scene.add(rimEW);

    for (const xSide of [-1, 1]) {
      const rimNS = new THREE.Mesh(rimNSGeo, rimNoDivingNSMat);
      rimNS.rotation.x = -Math.PI / 2;
      rimNS.position.set(xSide * (stepHalfWidth + rimSegLen / 2), 0.004, side * (poolHalfSize + rimWidth / 2));
      scene.add(rimNS);
    }
  }

  // 2. Recessed Pool Basin (16x16 floor at y = -0.65, shallow water at y = -0.45)
  const poolSize = poolHalfSize * 2;
  const poolFloorGeo = registry.getGeometry('env-pool-floor-geo', () => new THREE.PlaneGeometry(poolSize, poolSize));
  const poolFloor = new THREE.Mesh(poolFloorGeo, poolFloorMat);
  poolFloor.rotation.x = -Math.PI / 2;
  poolFloor.position.set(0, poolDepth, 0);
  scene.add(poolFloor);
  collidables.push(poolFloor);
  registerWalkableSurface(-poolHalfSize, poolHalfSize, -poolHalfSize, poolHalfSize, poolDepth);

  const waterGeo = registry.getGeometry('env-pool-water-geo', () => new THREE.PlaneGeometry(poolSize - 0.04, poolSize - 0.04));
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, poolWaterY, 0);
  scene.add(waterMesh);

  // Basin side walls (top flush at y = 0.0)
  const basinWallH = Math.abs(poolDepth);
  const basinWallT = 0.25;
  const basinEWGeo = registry.getGeometry('env-basin-ew-geo', () => new THREE.BoxGeometry(basinWallT, basinWallH, poolSize));
  for (const side of [-1, 1]) {
    const x = side * (poolHalfSize + basinWallT / 2);
    const mesh = new THREE.Mesh(basinEWGeo, poolWallMat);
    mesh.position.set(x, poolDepth / 2, 0);
    scene.add(mesh);
    collidables.push(mesh);
    registerBoxCollider(x - basinWallT / 2, poolDepth - 0.1, -poolHalfSize, x + basinWallT / 2, 0, poolHalfSize);
  }

  // North & South basin walls split around the wide 5m central stairs
  const segLen = poolHalfSize - stepHalfWidth;
  const basinNSSegGeo = registry.getGeometry('env-basin-ns-seg-geo', () => new THREE.BoxGeometry(segLen, basinWallH, basinWallT));
  for (const zSide of [-1, 1]) {
    const zCenter = zSide * (poolHalfSize + basinWallT / 2);
    for (const xSide of [-1, 1]) {
      const xCenter = xSide * (stepHalfWidth + segLen / 2);
      const mesh = new THREE.Mesh(basinNSSegGeo, poolWallMat);
      mesh.position.set(xCenter, poolDepth / 2, zCenter);
      scene.add(mesh);
      collidables.push(mesh);
      registerBoxCollider(
        xCenter - segLen / 2,
        poolDepth - 0.1,
        zCenter - basinWallT / 2,
        xCenter + segLen / 2,
        0,
        zCenter + basinWallT / 2
      );
    }
  }

  // Pool stairs on North and South
  const stepH = Math.abs(poolDepth) / 2;
  const stepGeo = registry.getGeometry('env-pool-step-geo', () => new THREE.BoxGeometry(stepHalfWidth * 2, stepH, stepDepth));
  for (const zSide of [-1, 1]) {
    const stepZ = zSide * (poolHalfSize - stepDepth / 2);
    const stepMesh = new THREE.Mesh(stepGeo, poolCopingMat);
    stepMesh.position.set(0, poolDepth + stepH / 2, stepZ);
    scene.add(stepMesh);
    collidables.push(stepMesh);
    registerBoxCollider(
      -stepHalfWidth,
      poolDepth - 0.05,
      stepZ - stepDepth / 2,
      stepHalfWidth,
      poolDepth + stepH,
      stepZ + stepDepth / 2,
      true
    );
  }

  // 3. Enclosed Perimeter Walls + Lower Tile Trim
  const wallNSGeo = registry.getGeometry('env-wall-ns-geo', () => new THREE.BoxGeometry(fullSpan + wallThickness * 2, wallHeight, wallThickness));
  const wallEWGeo = registry.getGeometry('env-wall-ew-geo', () => new THREE.BoxGeometry(wallThickness, wallHeight, fullSpan));
  const trimNSGeo = registry.getGeometry('env-trim-ns-geo', () => new THREE.BoxGeometry(fullSpan, 1.0, 0.04));
  const trimEWGeo = registry.getGeometry('env-trim-ew-geo', () => new THREE.BoxGeometry(0.04, 1.0, fullSpan));

  for (const side of [-1, 1]) {
    const zPos = side * (halfSize + wallThickness / 2);
    const wNS = new THREE.Mesh(wallNSGeo, wallMat);
    wNS.position.set(0, wallHeight / 2, zPos);
    scene.add(wNS);
    collidables.push(wNS);
    registerBoxCollider(-halfSize - wallThickness, -1, zPos - wallThickness / 2, halfSize + wallThickness, wallHeight, zPos + wallThickness / 2);

    const trimNS = new THREE.Mesh(trimNSGeo, wallTrimMat);
    trimNS.position.set(0, 0.5, side * (halfSize - 0.02));
    scene.add(trimNS);

    const xPos = side * (halfSize + wallThickness / 2);
    const wEW = new THREE.Mesh(wallEWGeo, wallMat);
    wEW.position.set(xPos, wallHeight / 2, 0);
    scene.add(wEW);
    collidables.push(wEW);
    registerBoxCollider(xPos - wallThickness / 2, -1, -halfSize - wallThickness, xPos + wallThickness / 2, wallHeight, halfSize + wallThickness);

    const trimEW = new THREE.Mesh(trimEWGeo, wallTrimMat);
    trimEW.position.set(side * (halfSize - 0.02), 0.5, 0);
    scene.add(trimEW);
  }

  // Vertical Emergency Exit & Service Elevator Doors mounted flush on the 4 walls
  const doorGeo = registry.getGeometry('env-door-geo', () => new THREE.PlaneGeometry(1.9, 2.8));
  const doorPlacements: ReadonlyArray<{ x: number; z: number; ry: number; key: string; tex: string }> = [
    { x: 0, z: -halfSize + 0.03, ry: 0, key: 'env-door-boarded', tex: 'door_emergency_exit_boarded.png' },
    { x: -halfSize + 0.03, z: 0, ry: Math.PI / 2, key: 'env-door-tape', tex: 'door_emergency_exit_tape.png' },
    { x: halfSize - 0.03, z: 0, ry: -Math.PI / 2, key: 'env-door-elevator', tex: 'door_elevator_tape.png' },
    { x: 0, z: halfSize - 0.03, ry: Math.PI, key: 'env-door-sign', tex: 'door_emergency_exit_sign.png' },
  ];
  for (const d of doorPlacements) {
    const dMat = registry.getMaterial(d.key, () => new THREE.MeshStandardMaterial({
      map: loadTexture(d.tex, 1, 1),
      roughness: 0.78,
      metalness: 0.18,
    }));
    const door = new THREE.Mesh(doorGeo, dMat);
    door.position.set(d.x, 1.4, d.z);
    door.rotation.y = d.ry;
    scene.add(door);
    collidables.push(door);
  }

  // 4. Downward-facing 5x5 Ceiling Grid (rotation.x = +Math.PI / 2 so normals point -Y)
  const ceilingTileGeo = registry.getGeometry('env-ceiling-tile-geo', () => new THREE.PlaneGeometry(10, 10));
  for (let gx = -20; gx <= 20; gx += 10) {
    for (let gz = -20; gz <= 20; gz += 10) {
      let mat = ceilingDarkMat;
      if ((gx === 0 && (gz === 0 || gz === -10 || gz === 10)) || (gz === 0 && (gx === -10 || gx === 10))) {
        mat = ceilingLightOnMat;
      } else if (
        (gx === -10 && gz === -10) ||
        (gx === 10 && gz === 10) ||
        (gx === 0 && (gz === -20 || gz === 20))
      ) {
        mat = ceilingLightOffMat;
      } else if (
        (gx === -20 && gz === -10) ||
        (gx === 20 && gz === 10) ||
        (gx === -10 && gz === 20) ||
        (gx === 10 && gz === -20)
      ) {
        mat = ceilingVentMat;
      } else if ((gx === -20 && gz === 20) || (gx === 20 && gz === -20)) {
        mat = ceilingOpenMat;
      }
      const tile = new THREE.Mesh(ceilingTileGeo, mat);
      tile.position.set(gx, wallHeight, gz);
      tile.rotation.x = Math.PI / 2;
      scene.add(tile);
      collidables.push(tile);
    }
  }

  // 5. Structural Pillars around the pool corners & outer colonnade
  const pillarGeo = registry.getGeometry('env-pillar-geo', () => new THREE.CylinderGeometry(
    CONFIG.arena.pillarRadius,
    CONFIG.arena.pillarRadius,
    wallHeight,
    20
  ));
  for (const [px, pz] of CONFIG.arena.pillarPositions) {
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(px, wallHeight / 2, pz);
    scene.add(pillar);
    collidables.push(pillar);
    registerCylinderCollider(px, pz, CONFIG.arena.pillarRadius, 0, wallHeight);
  }

  // 6. Wing Partition Walls (locker/shower alcove dividers)
  for (let i = 0; i < CONFIG.arena.partitionWalls.length; i++) {
    const pw = CONFIG.arena.partitionWalls[i];
    const pwGeo = registry.getGeometry(`env-partition-geo-${i}`, () => new THREE.BoxGeometry(pw.width, pw.height, pw.depth));
    const mesh = new THREE.Mesh(pwGeo, partitionMat);
    mesh.position.set(pw.x, pw.height / 2, pw.z);
    scene.add(mesh);
    collidables.push(mesh);
    registerBoxCollider(
      pw.x - pw.width / 2,
      0,
      pw.z - pw.depth / 2,
      pw.x + pw.width / 2,
      pw.height,
      pw.z + pw.depth / 2
    );
  }

  // 7. Walkable Raised Tiled Corner Platforms (0.34m step-up height)
  for (let i = 0; i < CONFIG.arena.raisedPlatforms.length; i++) {
    const rp = CONFIG.arena.raisedPlatforms[i];
    const rpGeo = registry.getGeometry(`env-platform-geo-${i}`, () => new THREE.BoxGeometry(rp.size, rp.height, rp.size));
    const mesh = new THREE.Mesh(rpGeo, platformMat);
    mesh.position.set(rp.x, rp.height / 2, rp.z);
    scene.add(mesh);
    collidables.push(mesh);
    const half = rp.size / 2;
    registerBoxCollider(rp.x - half, 0, rp.z - half, rp.x + half, rp.height, rp.z + half, true);
  }

  // 8. Industrial Cover Crates (walkable tops so player can jump on them)
  const { crateSize, crateHeight } = CONFIG.arena;
  const crateGeo = registry.getGeometry('env-crate-geo', () => new THREE.BoxGeometry(crateSize, crateHeight, crateSize));
  const halfCrate = crateSize / 2;
  for (let i = 0; i < CONFIG.arena.cratePositions.length; i++) {
    const [cx, cz] = CONFIG.arena.cratePositions[i];
    const crate = new THREE.Mesh(crateGeo, i % 2 === 0 ? crateBoltsMat : cratePlainMat);
    crate.position.set(cx, crateHeight / 2, cz);
    scene.add(crate);
    collidables.push(crate);
    registerBoxCollider(cx - halfCrate, 0, cz - halfCrate, cx + halfCrate, crateHeight, cz + halfCrate, true);
  }

  const baseBg = new THREE.Color(CONFIG.render.backgroundColor);
  const baseFog = new THREE.Color(CONFIG.render.fogColor);
  const darkColor = new THREE.Color(0x000000);

  return {
    setLightLevel: (level: number) => {
      const k = Math.max(0, Math.min(1, level));
      scene.environmentIntensity = 0.28 * k;
      hemi.intensity = 0.58 * k;
      dir.intensity = 0.48 * k;
      poolLight.intensity = 7.5 * k;
      for (const wl of wingLights) {
        wl.intensity = 5.0 * k;
      }
      ceilingLightOnMat.emissiveIntensity = 0.65 * k;
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(darkColor).lerp(baseBg, k);
      }
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(darkColor).lerp(baseFog, k);
      }
    },
  };
}
