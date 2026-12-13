import { CONFIG } from './config';

export type WeaponState = 'idle' | 'firing' | 'reloading';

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

  private readonly callbacks: WeaponCallbacks;

  constructor(private readonly cfg: typeof CONFIG.weapon, callbacks: WeaponCallbacks = {}) {
    this.ammo = cfg.magSize;
    this.callbacks = callbacks;
  }

  get stateReadonly(): WeaponState { return this.state; }
  get ammoCount(): number { return this.ammo; }
  get isReloading(): boolean { return this.state === 'reloading'; }
  get isOnCooldown(): boolean { return this.fireCooldown > 0; }
  get reloadProgress(): number {
    if (this.state !== 'reloading' || this.cfg.reloadTime <= 0) return 0;
    return 1 - Math.max(0, this.reloadTimer) / this.cfg.reloadTime;
  }

  reset(): void {
    this.state = 'idle';
    this.ammo = this.cfg.magSize;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
  }

  fire(): boolean {
    if (this.state === 'reloading') return false;
    if (this.fireCooldown > 0) return false;
    if (this.ammo <= 0) {
      this.callbacks.onEmpty?.();
      return false;
    }

    this.ammo -= 1;
    this.fireCooldown = this.cfg.fireRate;
    this.state = 'firing';
    this.callbacks.onFire?.();

    if (this.ammo <= 0) {
      this.reload();
    }
    return true;
  }

  reload(): boolean {
    if (this.state === 'reloading') return false;
    if (this.ammo >= this.cfg.magSize) return false;

    this.state = 'reloading';
    this.reloadTimer = this.cfg.reloadTime;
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
        this.ammo = this.cfg.magSize;
        this.state = 'idle';
        this.callbacks.onReloadComplete?.();
      }
    }

    return prev !== this.state;
  }
}
