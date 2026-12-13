import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { CONFIG } from '../game/config';

/**
 * Pistol viewmodel attached directly to the camera.
 * Loads /assets/guns/OBJ/Pistol.obj + Pistol.mtl once at startup via MTLLoader + OBJLoader.
 * Procedural animation only (idle bob, walk sway, recoil kick, reload tilt/drop).
 */
export class WeaponViewmodel {
  private readonly root = new THREE.Object3D();
  private pistol: THREE.Object3D | null = null;
  private readonly muzzleAnchor = new THREE.Object3D();

  private bobTime = 0;
  private walkTime = 0;
  private recoil = 0;
  private reloading = false;
  private reloadElapsed = 0;
  private reloadDuration: number = CONFIG.weapon.reloadTime;

  private loaded = false;
  private loadError: string | null = null;

  private readonly basePos: THREE.Vector3;
  private readonly baseRot: THREE.Euler;
  private readonly baseScale: number;
  private readonly muzzleOffset: THREE.Vector3;

  private readonly tmpVec = new THREE.Vector3();
  private currentUpgradeLevel = 0;

  constructor(camera: THREE.Camera, scene: THREE.Scene) {
    if (camera.parent !== scene) {
      scene.add(camera);
    }

    const { offsetPosition, offsetRotation, offsetScale, muzzleOffset } = CONFIG.weapon.viewmodel;
    this.basePos = new THREE.Vector3(offsetPosition[0], offsetPosition[1], offsetPosition[2]);
    this.baseRot = new THREE.Euler(offsetRotation[0], offsetRotation[1], offsetRotation[2]);
    this.baseScale = offsetScale;
    this.muzzleOffset = new THREE.Vector3(muzzleOffset[0], muzzleOffset[1], muzzleOffset[2]);

    this.root.position.copy(this.basePos);
    this.root.rotation.copy(this.baseRot);
    camera.add(this.root);

    this.loadWeapon();
  }

  private async loadWeapon(): Promise<void> {
    await this.loadModel('Pistol');
  }

  private async loadModel(modelName: string): Promise<void> {
    try {
      const mtlLoader = new MTLLoader();
      mtlLoader.setPath(`${import.meta.env.BASE_URL}assets/guns/OBJ/`);
      const materials = await mtlLoader.loadAsync(`${modelName}.mtl`);
      materials.preload();

      const objLoader = new OBJLoader();
      objLoader.setMaterials(materials);
      objLoader.setPath(`${import.meta.env.BASE_URL}assets/guns/OBJ/`);
      const obj = await objLoader.loadAsync(`${modelName}.obj`);

      // Normalize OBJ pivot and unit scale so all gun models sit cleanly at offsetPosition
      const box = new THREE.Box3().setFromObject(obj);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const normScale = 1 / maxDim;

      obj.position.copy(center).multiplyScalar(-normScale);
      obj.scale.setScalar(normScale);

      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).frustumCulled = false;
        }
      });

      const wrapper = new THREE.Group();
      wrapper.add(obj);
      wrapper.scale.setScalar(this.baseScale);
      wrapper.add(this.muzzleAnchor);
      this.muzzleAnchor.position.copy(this.muzzleOffset);

      this.pistol = wrapper;
      this.root.add(this.pistol);
      this.loaded = true;
    } catch (err) {
      this.loadError = err instanceof Error ? err.message : String(err);
      console.error(`[WeaponViewmodel] failed to load ${modelName}:`, this.loadError);
    }
  }

  private async upgrade(): Promise<void> {
    await this.setTier((this.currentUpgradeLevel + 1) % CONFIG.weapon.tiers.length);
  }

  async setTier(tierIndex: number): Promise<void> {
    const count = CONFIG.weapon.tiers.length;
    const nextLevel = ((tierIndex % count) + count) % count;
    if (nextLevel === this.currentUpgradeLevel && this.pistol) {
      return;
    }

    if (this.pistol) {
      this.pistol.remove(this.muzzleAnchor);
      this.root.remove(this.pistol);
      this.pistol = null;
    }
    this.loaded = false;
    this.loadError = null;
    this.currentUpgradeLevel = nextLevel;

    await this.loadModel(CONFIG.weapon.tiers[this.currentUpgradeLevel].modelName);
  }

  triggerUpgrade(): void {
    void this.upgrade();
  }

  kick(amount: number): void {
    this.recoil = Math.min(1.5, this.recoil + amount);
  }

  startReload(duration: number): void {
    this.reloading = true;
    this.reloadElapsed = 0;
    this.reloadDuration = Math.max(0.1, duration);
  }

  reset(): void {
    this.recoil = 0;
    this.reloading = false;
    this.reloadElapsed = 0;
    if (this.currentUpgradeLevel !== 0) {
      void this.setTier(0);
    } else if (this.pistol) {
      this.pistol.position.set(0, 0, 0);
      this.pistol.rotation.set(0, 0, 0);
    }
  }

  update(delta: number, isMoving = false, isSprinting = false): void {
    if (!this.loaded || !this.pistol) return;

    this.bobTime += delta * CONFIG.weapon.bobSpeed;
    const idleBobY = Math.sin(this.bobTime) * CONFIG.weapon.bobAmount;
    const idleBobX = Math.cos(this.bobTime * 0.65) * CONFIG.weapon.bobAmount * 0.5;

    let walkBobX = 0;
    let walkBobY = 0;
    if (isMoving) {
      const freq = CONFIG.weapon.walkBobSpeed * (isSprinting ? 1.35 : 1.0);
      this.walkTime += delta * freq;
      walkBobX = Math.cos(this.walkTime * 0.5) * CONFIG.weapon.walkBobAmount;
      walkBobY = Math.abs(Math.sin(this.walkTime)) * -CONFIG.weapon.walkBobAmount * 0.8;
    }

    this.recoil = Math.max(0, this.recoil - delta * CONFIG.weapon.recoilDecay);

    let reloadDrop = 0;
    let reloadPitch = 0;
    let reloadRoll = 0;
    if (this.reloading) {
      this.reloadElapsed += delta;
      const t = Math.min(1, this.reloadElapsed / this.reloadDuration);
      const curve = Math.sin(t * Math.PI);
      reloadDrop = -0.15 * curve;
      reloadPitch = -0.58 * curve;
      reloadRoll = 0.42 * curve + Math.sin(t * Math.PI * 2) * 0.14;
      if (t >= 1) {
        this.reloading = false;
      }
    }

    this.pistol.position.set(
      idleBobX + walkBobX,
      idleBobY + walkBobY + reloadDrop + this.recoil * 0.02,
      this.recoil * 0.09
    );
    this.pistol.rotation.set(
      this.recoil * 0.34 + reloadPitch,
      0,
      reloadRoll
    );
  }

  getMuzzleWorldPosition(): THREE.Vector3 | null {
    if (!this.loaded || !this.pistol) return null;
    this.root.updateWorldMatrix(true, true);
    this.muzzleAnchor.getWorldPosition(this.tmpVec);
    return this.tmpVec.clone();
  }

  dispose(): void {
    if (this.pistol) {
      this.pistol.remove(this.muzzleAnchor);
      this.root.remove(this.pistol);
      this.pistol = null;
    }
    this.loaded = false;
  }

  get isLoaded(): boolean { return this.loaded; }
  get loadErrorMessage(): string | null { return this.loadError; }
}
