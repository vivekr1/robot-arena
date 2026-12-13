import { CONFIG } from './config';

export type WeaponState = 'idle' | 'firing' | 'reloading';
export type WeaponTierConfig = (typeof CONFIG.weapon.tiers)[number];

export interface WeaponCallbacks {
  onFire?: () => void;
  onEmpty?: () => void;
  onReload?: () => void;
  onReloadComplete?: () => void;
}

/**
 * Pure gameplay weapon state machine. Frame-rate independent (× delta).
 * Semi-auto: one trigger call fires at most one shot, gated by cooldown, mag, and reload state.
 */
export class Weapon {
  private state: WeaponState = 'idle';
  private ammo = 0;
  private fireCooldown = 0;
  private reloadTimer = 0;
  private activeTierIndex = 0;
  private activeTier: WeaponTierConfig;

  private readonly callbacks: WeaponCallbacks;

  constructor(private readonly cfg: typeof CONFIG.weapon, callbacks: WeaponCallbacks = {}) {
    this.activeTier = cfg.tiers[0];
    this.ammo = this.activeTier.magSize;
    this.callbacks = callbacks;
  }

  get stateReadonly(): WeaponState { return this.state; }
  get ammoCount(): number { return this.ammo; }
  get magSize(): number { return this.activeTier.magSize; }
  get reloadTime(): number { return this.activeTier.reloadTime; }
  get fireRate(): number { return this.activeTier.fireRate; }
  get damage(): number { return this.activeTier.damage; }
  get recoil(): number { return this.activeTier.recoil; }
  get trauma(): number { return this.activeTier.trauma; }
  get tierIndex(): number { return this.activeTierIndex; }
  get tierConfig(): WeaponTierConfig { return this.activeTier; }
  get isReloading(): boolean { return this.state === 'reloading'; }
  get isOnCooldown(): boolean { return this.fireCooldown > 0; }
  get reloadProgress(): number {
    if (this.state !== 'reloading' || this.activeTier.reloadTime <= 0) return 0;
    return 1 - Math.max(0, this.reloadTimer) / this.activeTier.reloadTime;
  }

  setTier(index: number): void {
    const count = this.cfg.tiers.length;
    this.activeTierIndex = ((index % count) + count) % count;
    this.activeTier = this.cfg.tiers[this.activeTierIndex];
    this.state = 'idle';
    this.ammo = this.activeTier.magSize;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
  }

  reset(): void {
    this.setTier(0);
  }

  fire(): boolean {
    if (this.state === 'reloading') return false;
    if (this.fireCooldown > 0) return false;
    if (this.ammo <= 0) {
      this.callbacks.onEmpty?.();
      return false;
    }

    this.ammo -= 1;
    this.fireCooldown = this.activeTier.fireRate;
    this.state = 'firing';
    this.callbacks.onFire?.();

    if (this.ammo <= 0) {
      this.reload();
    }
    return true;
  }

  reload(): boolean {
    if (this.state === 'reloading') return false;
    if (this.ammo >= this.activeTier.magSize) return false;

    this.state = 'reloading';
    this.reloadTimer = this.activeTier.reloadTime;
    this.callbacks.onReload?.();
    return true;
  }

  update(delta: number): boolean {
    const prev = this.state;

    if (this.state === 'firing') {
      this.state = 'idle';
    }

    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - delta);
    }

    if (this.state === 'reloading') {
      this.reloadTimer = Math.max(0, this.reloadTimer - delta);
      if (this.reloadTimer <= 0) {
        this.ammo = this.activeTier.magSize;
        this.state = 'idle';
        this.callbacks.onReloadComplete?.();
      }
    }

    return prev !== this.state;
  }
}
