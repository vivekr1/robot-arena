import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { CONFIG, EnemyTierKey } from '../game/config';
import { Enemy } from '../game/enemy';
import { registry } from './registry';

interface EnemyVisual {
  enemy: Enemy;
  group: THREE.Group;
  modelRoot: THREE.Object3D;
  meshRefs: Array<{ mesh: THREE.Mesh; baseMat: THREE.Material | THREE.Material[] }>;
  baseScale: number;
}

/**
 * Loads /assets/robot/OBJ/Robot.obj + Robot.mtl once at startup and manages
 * pooled/shared tier materials and procedural per-frame robot animations.
 */
export class EnemyViewManager {
  private readonly scene: THREE.Scene;
  private readonly visuals = new Map<number, EnemyVisual>();
  private readonly raycastGroups: THREE.Object3D[] = [];

  private templateModel: THREE.Object3D | null = null;
  private readonly tierMaterials = new Map<EnemyTierKey, Map<string, THREE.MeshStandardMaterial>>();
  private readonly hitFlashMat: THREE.MeshStandardMaterial;

  private loaded = false;
  private loadError: string | null = null;
  private readonly loadPromise: Promise<void>;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.hitFlashMat = registry.getMaterial('enemy-hit-flash', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x9be8ff),
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }));

    this.loadPromise = this.loadRobotTemplate();
  }

  get isLoaded(): boolean { return this.loaded; }
  get loadErrorMessage(): string | null { return this.loadError; }
  ready(): Promise<void> { return this.loadPromise; }

  private async loadRobotTemplate(): Promise<void> {
    try {
      const mtlLoader = new MTLLoader();
      mtlLoader.setPath(`${import.meta.env.BASE_URL}assets/robot/OBJ/`);
      const mtlCreator = await mtlLoader.loadAsync('Robot.mtl');
      mtlCreator.preload();

      const objLoader = new OBJLoader();
      objLoader.setMaterials(mtlCreator);
      objLoader.setPath(`${import.meta.env.BASE_URL}assets/robot/OBJ/`);
      const obj = await objLoader.loadAsync('Robot.obj');

      // Build shared tinted materials per tier in registry
      const tiers: EnemyTierKey[] = ['tier1', 'tier2', 'tier3'];
      for (const tier of tiers) {
        const tierTint = new THREE.Color(CONFIG.enemies[tier].tint);
        const matMap = new Map<string, THREE.MeshStandardMaterial>();
        obj.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const src of srcMats) {
              const name = src.name || 'default';
              if (!matMap.has(name)) {
                const mat = registry.getMaterial(`robot-${tier}-${name}`, () => {
                  const baseColor = (src as THREE.MeshPhongMaterial).color?.clone() ?? new THREE.Color(0x888888);
                  if (name === 'Main' || name === 'Grey') {
                    baseColor.lerp(tierTint, 0.55);
                  }
                  const emissive = name === 'Main' ? tierTint.clone().multiplyScalar(0.16) : new THREE.Color(0x000000);
                  return new THREE.MeshStandardMaterial({
                    color: baseColor,
                    emissive,
                    roughness: 0.52,
                    metalness: 0.35,
                  });
                });
                matMap.set(name, mat);
              }
            }
          }
        });
        this.tierMaterials.set(tier, matMap);
      }

      this.templateModel = obj;
      this.loaded = true;

      // Upgrade any visuals created before template finished loading
      for (const vis of this.visuals.values()) {
        this.attachTemplateToVisual(vis);
      }
    } catch (err) {
      this.loadError = err instanceof Error ? err.message : String(err);
      console.error('[EnemyViewManager] failed to load Robot.obj:', this.loadError);
    }
  }

  private attachTemplateToVisual(vis: EnemyVisual): void {
    if (!this.templateModel) return;

    // Clear existing placeholder children
    while (vis.modelRoot.children.length > 0) {
      vis.modelRoot.remove(vis.modelRoot.children[0]);
    }
    vis.meshRefs.length = 0;

    const clone = this.templateModel.clone(true);
    const matMap = this.tierMaterials.get(vis.enemy.tier);

    clone.traverse((child) => {
      child.userData.enemyId = vis.enemy.id;
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (matMap) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => matMap.get(m.name || 'default') ?? m);
          } else {
            mesh.material = matMap.get(mesh.material.name || 'default') ?? mesh.material;
          }
        }
        vis.meshRefs.push({ mesh, baseMat: mesh.material });
      }
    });

    vis.modelRoot.add(clone);
  }

  private createVisual(enemy: Enemy): EnemyVisual {
    const group = new THREE.Group();
    group.userData.enemyId = enemy.id;
    group.position.set(enemy.position.x, enemy.position.y, enemy.position.z);

    const modelRoot = new THREE.Group();
    modelRoot.userData.enemyId = enemy.id;
    const baseScale = CONFIG.enemies.modelBaseScale * CONFIG.enemies[enemy.tier].scale;
    modelRoot.scale.setScalar(baseScale);
    group.add(modelRoot);

    const vis: EnemyVisual = {
      enemy,
      group,
      modelRoot,
      meshRefs: [],
      baseScale,
    };

    if (this.templateModel) {
      this.attachTemplateToVisual(vis);
    } else {
      // Temporary hit-box silhouette while Robot.obj finishes async download
      const fallbackGeo = registry.getGeometry('enemy-fallback-geo', () => new THREE.BoxGeometry(1.4, 3.8, 1.2));
      const fallbackMat = registry.getMaterial(`enemy-fallback-${enemy.tier}`, () => new THREE.MeshStandardMaterial({
        color: CONFIG.enemies[enemy.tier].tint,
        roughness: 0.6,
      }));
      const mesh = new THREE.Mesh(fallbackGeo, fallbackMat);
      mesh.position.y = 1.9;
      mesh.userData.enemyId = enemy.id;
      modelRoot.add(mesh);
      vis.meshRefs.push({ mesh, baseMat: fallbackMat });
    }

    this.scene.add(group);
    this.visuals.set(enemy.id, vis);
    return vis;
  }

  sync(enemies: readonly Enemy[]): void {
    const activeIds = new Set<number>();
    this.raycastGroups.length = 0;

    for (const enemy of enemies) {
      if (enemy.state === 'dead') continue;
      activeIds.add(enemy.id);

      let vis = this.visuals.get(enemy.id);
      if (!vis) {
        vis = this.createVisual(enemy);
      }

      if (enemy.isAlive) {
        this.raycastGroups.push(vis.group);
      }

      vis.group.position.set(enemy.position.x, enemy.position.y, enemy.position.z);
      vis.group.rotation.y = enemy.yaw;

      // Hit flash material swap
      const flashing = enemy.hitFlashTimer > 0 && enemy.isAlive;
      for (const ref of vis.meshRefs) {
        ref.mesh.material = flashing ? this.hitFlashMat : ref.baseMat;
      }

      if (enemy.state === 'dying') {
        const t = enemy.deathProgress;
        const shrink = Math.max(0.05, 1 - t * 0.85);
        vis.modelRoot.scale.setScalar(vis.baseScale * shrink);
        vis.modelRoot.rotation.x = -t * 1.25;
        vis.modelRoot.position.y = -t * 0.35;
      } else {
        const bobY = enemy.state === 'moving' ? Math.abs(Math.sin(enemy.walkCycle)) * 0.06 : Math.sin(performance.now() * 0.003 + enemy.id) * 0.02;
        const swayZ = enemy.state === 'moving' ? Math.sin(enemy.walkCycle) * 0.055 : 0;
        const lungePitch = enemy.attackPulse * 0.32;
        vis.modelRoot.scale.setScalar(vis.baseScale);
        vis.modelRoot.position.set(0, bobY, enemy.attackPulse * 0.18);
        vis.modelRoot.rotation.set(lungePitch, 0, swayZ);
      }
    }

    // Remove visuals for dead/cleared enemies
    for (const [id, vis] of this.visuals.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.visuals.delete(id);
      }
    }
  }

  getRaycastTargets(): THREE.Object3D[] {
    return this.raycastGroups;
  }

  clear(): void {
    for (const vis of this.visuals.values()) {
      this.scene.remove(vis.group);
    }
    this.visuals.clear();
    this.raycastGroups.length = 0;
  }
}
