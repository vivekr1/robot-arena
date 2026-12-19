import * as THREE from 'three';
import { CONFIG } from '../game/config';
import { registry } from './registry';

interface MuzzleItem {
  group: THREE.Group;
  life: number;
  maxLife: number;
}

interface SparkItem {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

export interface TracerStyle {
  color: number;
  width: number;
  duration: number;
}

interface TracerItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  width: number;
}

interface DecalItem {
  mesh: THREE.Mesh;
  age: number;
  active: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

/**
 * Pooled VFX & Surface Decal system.
 * All geometries, materials, textures, and pool meshes are pre-allocated once at startup.
 * No allocations inside update(), and no mutating shared material opacity across instances.
 */
export class VfxPool {
  private readonly muzzlePool: MuzzleItem[] = [];
  private readonly sparkPool: SparkItem[] = [];
  private readonly tracerPool: TracerItem[] = [];
  private readonly decalPool: DecalItem[] = [];
  private decalCursor = 0;

  private readonly muzzleLight = new THREE.PointLight(0xffc980, 0, 22, 1.35);
  private readonly muzzleLightMaxLife = 0.22;
  private readonly muzzleLightPeakIntensity = 36.0;
  private muzzleLightLife = 0;

  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpRollQuat = new THREE.Quaternion();

  private scene: THREE.Scene | null = null;

  constructor() {
    const flashGeo = registry.getGeometry('vfx-flash-plane', () => new THREE.PlaneGeometry(0.24, 0.24));
    const flashMat = registry.getMaterial('vfx-flash-mat', () => new THREE.MeshBasicMaterial({
      map: this.createFlashTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));

    for (let i = 0; i < CONFIG.vfx.muzzleFlashPoolSize; i++) {
      const group = new THREE.Group();
      const planeA = new THREE.Mesh(flashGeo, flashMat);
      const planeB = new THREE.Mesh(flashGeo, flashMat);
      planeB.rotation.z = Math.PI / 4;
      group.add(planeA, planeB);
      group.visible = false;
      this.muzzlePool.push({ group, life: 0, maxLife: CONFIG.vfx.muzzleFlashDuration });
    }

    const sparkGeo = registry.getGeometry('vfx-spark-geo', () => new THREE.OctahedronGeometry(0.035, 0));
    const wallSparkMat = registry.getMaterial('vfx-spark-wall', () => new THREE.MeshBasicMaterial({
      color: 0xffb84d,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }));
    const robotSparkMat = registry.getMaterial('vfx-spark-robot', () => new THREE.MeshBasicMaterial({
      color: 0x72f0ff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }));

    for (let i = 0; i < CONFIG.vfx.sparkPoolSize; i++) {
      const mesh = new THREE.Mesh(sparkGeo, i % 2 === 0 ? wallSparkMat : robotSparkMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.sparkPool.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: CONFIG.vfx.sparkDuration,
        baseScale: 1,
      });
    }

    const tracerGeo = registry.getGeometry('vfx-tracer-geo', () => {
      const g = new THREE.CylinderGeometry(0.008, 0.008, 1, 6);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const tracerMat = registry.getMaterial('vfx-tracer-mat', () => new THREE.MeshBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));

    for (let i = 0; i < CONFIG.vfx.tracerPoolSize; i++) {
      const mesh = new THREE.Mesh(tracerGeo, tracerMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.tracerPool.push({ mesh, life: 0, maxLife: CONFIG.vfx.tracerDuration, width: 1 });
    }

    const decalGeo = registry.getGeometry('vfx-decal-geo', () => new THREE.PlaneGeometry(1, 1));
    const decalMat = registry.getMaterial('vfx-decal-mat', () => new THREE.MeshBasicMaterial({
      map: this.createDecalTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));

    for (let i = 0; i < CONFIG.vfx.decalPoolSize; i++) {
      const mesh = new THREE.Mesh(decalGeo, decalMat);
      mesh.visible = false;
      this.decalPool.push({ mesh, age: 0, active: false });
    }
  }

  private createFlashTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;

    const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
    grad.addColorStop(0, 'rgba(255, 255, 245, 1)');
    grad.addColorStop(0.28, 'rgba(255, 200, 95, 0.9)');
    grad.addColorStop(0.62, 'rgba(255, 105, 30, 0.35)');
    grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 4-point star flare
    ctx.fillStyle = 'rgba(255, 245, 210, 0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, cx, cx * 0.92, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cx, 3.5, cx * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createDecalTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;

    const scorch = ctx.createRadialGradient(cx, cx, 2, cx, cx, cx * 0.95);
    scorch.addColorStop(0, 'rgba(12, 12, 14, 0.96)');
    scorch.addColorStop(0.28, 'rgba(24, 24, 26, 0.85)');
    scorch.addColorStop(0.55, 'rgba(42, 44, 46, 0.42)');
    scorch.addColorStop(1, 'rgba(30, 32, 34, 0)');
    ctx.fillStyle = scorch;
    ctx.fillRect(0, 0, size, size);

    // Jagged chip core
    ctx.fillStyle = 'rgba(6, 7, 8, 1)';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = i % 2 === 0 ? 8 : 5;
      const px = cx + Math.cos(a) * r;
      const py = cx + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  addToScene(scene: THREE.Scene): void {
    this.scene = scene;
    for (const item of this.muzzlePool) scene.add(item.group);
    for (const item of this.sparkPool) scene.add(item.mesh);
    for (const item of this.tracerPool) scene.add(item.mesh);
    for (const item of this.decalPool) scene.add(item.mesh);
    scene.add(this.muzzleLight);
  }

  clearAll(): void {
    for (const item of this.muzzlePool) {
      item.life = 0;
      item.group.visible = false;
    }
    for (const item of this.sparkPool) {
      item.life = 0;
      item.mesh.visible = false;
    }
    for (const item of this.tracerPool) {
      item.life = 0;
      item.mesh.visible = false;
    }
    for (const item of this.decalPool) {
      item.active = false;
      item.age = 0;
      item.mesh.visible = false;
    }
    this.decalCursor = 0;
    this.muzzleLight.intensity = 0;
    this.muzzleLightLife = 0;
  }

  triggerMuzzle(pos: THREE.Vector3): void {
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.intensity = this.muzzleLightPeakIntensity;
    this.muzzleLightLife = this.muzzleLightMaxLife;

    for (const item of this.muzzlePool) {
      if (item.life <= 0) {
        item.life = item.maxLife;
        item.group.position.copy(pos);
        item.group.scale.setScalar(1);
        item.group.visible = true;
        return;
      }
    }
  }

  triggerTracer(start: THREE.Vector3, end: THREE.Vector3, style?: TracerStyle): void {
    const color = style?.color ?? 0xffe4a8;
    const width = style?.width ?? 1;
    const duration = style?.duration ?? CONFIG.vfx.tracerDuration;
    const mat = registry.getMaterial(`vfx-tracer-mat-${color.toString(16)}`, () => new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));

    for (const item of this.tracerPool) {
      if (item.life <= 0) {
        this.tmpDir.subVectors(end, start);
        const len = this.tmpDir.length();
        if (len < 0.05) return;

        item.mesh.material = mat;
        this.tmpMid.addVectors(start, end).multiplyScalar(0.5);
        item.mesh.position.copy(this.tmpMid);
        item.mesh.lookAt(end);
        item.width = width;
        item.mesh.scale.set(width, width, len);
        item.maxLife = duration;
        item.life = duration;
        item.mesh.visible = true;
        return;
      }
    }
  }

  triggerImpact(point: THREE.Vector3, normal: THREE.Vector3, isRobot = false): void {
    const sparkMat = registry.getMaterial(
      isRobot ? 'vfx-spark-robot' : 'vfx-spark-wall',
      () => new THREE.MeshBasicMaterial({ color: isRobot ? 0x72f0ff : 0xffb84d })
    );

    let spawned = 0;
    for (const item of this.sparkPool) {
      if (item.life <= 0) {
        item.mesh.material = sparkMat;
        item.mesh.position.copy(point).addScaledVector(normal, 0.03);
        const spread = 2.6;
        item.vel.set(
          normal.x * 2.8 + (Math.random() - 0.5) * spread,
          normal.y * 2.8 + (Math.random() - 0.3) * spread,
          normal.z * 2.8 + (Math.random() - 0.5) * spread
        );
        item.baseScale = isRobot ? 1.25 : 0.95;
        item.mesh.scale.setScalar(item.baseScale);
        item.life = item.maxLife;
        item.mesh.visible = true;
        spawned++;
        if (spawned >= 5) break;
      }
    }
  }

  triggerDecal(point: THREE.Vector3, normal: THREE.Vector3): void {
    const item = this.decalPool[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % this.decalPool.length;

    item.mesh.position.copy(point).addScaledVector(normal, 0.008);
    this.tmpQuat.setFromUnitVectors(Z_AXIS, normal);
    this.tmpRollQuat.setFromAxisAngle(normal, Math.random() * Math.PI * 2);
    item.mesh.quaternion.copy(this.tmpRollQuat).multiply(this.tmpQuat);

    const s = CONFIG.vfx.decalSize * (0.85 + Math.random() * 0.35);
    item.mesh.scale.set(s, s, 1);
    item.mesh.visible = true;
    item.active = true;
    item.age = 0;
  }

  update(delta: number, camera: THREE.Camera): void {
    if (this.muzzleLightLife > 0) {
      this.muzzleLightLife = Math.max(0, this.muzzleLightLife - delta);
      const k = this.muzzleLightLife / this.muzzleLightMaxLife;
      this.muzzleLight.intensity = this.muzzleLightPeakIntensity * k * k;
    }

    for (const item of this.muzzlePool) {
      if (item.life <= 0) continue;
      item.life = Math.max(0, item.life - delta);
      const t = item.life / item.maxLife;
      item.group.lookAt(camera.position);
      item.group.scale.setScalar(0.6 + 0.65 * t);
      if (item.life <= 0) item.group.visible = false;
    }

    for (const item of this.tracerPool) {
      if (item.life <= 0) continue;
      item.life = Math.max(0, item.life - delta);
      const t = item.life / item.maxLife;
      item.mesh.scale.x = item.width * t;
      item.mesh.scale.y = item.width * t;
      if (item.life <= 0) item.mesh.visible = false;
    }

    for (const item of this.sparkPool) {
      if (item.life <= 0) continue;
      item.life = Math.max(0, item.life - delta);
      item.vel.y -= 9.5 * delta;
      item.mesh.position.addScaledVector(item.vel, delta);
      const t = item.life / item.maxLife;
      item.mesh.scale.setScalar(item.baseScale * t);
      if (item.life <= 0) item.mesh.visible = false;
    }

    const maxAge = CONFIG.vfx.decalLifetime;
    for (const item of this.decalPool) {
      if (!item.active) continue;
      item.age += delta;
      if (item.age >= maxAge - 0.5) {
        const shrink = Math.max(0, (maxAge - item.age) / 0.5);
        item.mesh.scale.setScalar(CONFIG.vfx.decalSize * shrink);
      }
      if (item.age >= maxAge) {
        item.active = false;
        item.mesh.visible = false;
      }
    }
  }

  get activeDecalCount(): number {
    let count = 0;
    for (const d of this.decalPool) if (d.active) count++;
    return count;
  }

  dispose(): void {
    if (this.scene) {
      for (const item of this.muzzlePool) this.scene.remove(item.group);
      for (const item of this.sparkPool) this.scene.remove(item.mesh);
      for (const item of this.tracerPool) this.scene.remove(item.mesh);
      for (const item of this.decalPool) this.scene.remove(item.mesh);
      this.scene.remove(this.muzzleLight);
      this.scene = null;
    }
  }
}

export const vfxPool = new VfxPool();
