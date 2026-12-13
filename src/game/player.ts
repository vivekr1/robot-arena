import { keyboard } from './input';
import { getGroundHeight, resolveHorizontalCollision } from './collision';
import { CONFIG } from './config';

export { keyboard };

export interface MoveKeys {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  jump: boolean;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export class Player {
  position: Vec3Like = {
    x: CONFIG.player.spawnPosition[0],
    y: CONFIG.player.spawnPosition[1],
    z: CONFIG.player.spawnPosition[2],
  };
  velocityY = 0;
  yaw: number = CONFIG.player.spawnYaw;
  pitch = 0;
  onGround = true;
  health: number = CONFIG.player.maxHealth;
  isMoving = false;
  isSprinting = false;
  damageFlash = 0;

  private readonly onDeathCallbacks: Array<() => void> = [];
  private readonly onDamageCallbacks: Array<(amount: number) => void> = [];

  get isDead(): boolean {
    return this.health <= 0;
  }

  onDamage(cb: (amount: number) => void): void {
    this.onDamageCallbacks.push(cb);
  }

  onDeath(cb: () => void): void {
    this.onDeathCallbacks.push(cb);
  }

  reset(): void {
    this.position.x = CONFIG.player.spawnPosition[0];
    this.position.y = CONFIG.player.spawnPosition[1];
    this.position.z = CONFIG.player.spawnPosition[2];
    this.velocityY = 0;
    this.yaw = CONFIG.player.spawnYaw;
    this.pitch = 0;
    this.onGround = true;
    this.health = CONFIG.player.maxHealth;
    this.isMoving = false;
    this.isSprinting = false;
    this.damageFlash = 0;
  }

  applyLookDelta(dx: number, dy: number): void {
    if (this.isDead) return;
    const sens = CONFIG.player.mouseSensitivity;
    this.yaw -= dx * sens;
    this.pitch -= dy * sens;
    const half = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-half, Math.min(half, this.pitch));
  }

  takeDamage(amount: number): void {
    if (this.isDead || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 1.0;
    for (const cb of this.onDamageCallbacks) cb(amount);
    if (this.health <= 0) {
      this.health = 0;
      for (const cb of this.onDeathCallbacks) cb();
    }
  }

  update(delta: number, keys: MoveKeys, controlsActive: boolean): void {
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - delta / CONFIG.player.damageFlashDuration);
    }

    if (this.isDead || !controlsActive) {
      this.isMoving = false;
      this.isSprinting = false;
      return;
    }

    const cfg = CONFIG.player;
    const speed = cfg.walkSpeed * (keys.sprint ? cfg.sprintMultiplier : 1);
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    let dirX = 0;
    let dirZ = 0;
    if (keys.forward) { dirX -= sinY; dirZ -= cosY; }
    if (keys.backward) { dirX += sinY; dirZ += cosY; }
    if (keys.left) { dirX -= cosY; dirZ += sinY; }
    if (keys.right) { dirX += cosY; dirZ -= sinY; }

    const len = Math.hypot(dirX, dirZ);
    if (len > 0) {
      dirX /= len;
      dirZ /= len;
    }
    this.isMoving = len > 0.01;
    this.isSprinting = this.isMoving && keys.sprint;

    // Move horizontally and resolve against world colliders (with smooth wall sliding)
    const nextX = this.position.x + dirX * speed * delta;
    const nextZ = this.position.z + dirZ * speed * delta;
    const resolved = resolveHorizontalCollision(
      nextX,
      this.position.y,
      nextZ,
      cfg.radius,
      cfg.bodyHeight,
      cfg.stepHeight
    );
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    // Jump & gravity
    if (keys.jump && this.onGround) {
      this.velocityY = cfg.jumpVelocity;
      this.onGround = false;
    }

    this.velocityY += cfg.gravity * delta;
    this.position.y += this.velocityY * delta;

    const floorY = getGroundHeight(
      this.position.x,
      this.position.z,
      cfg.radius,
      this.position.y,
      cfg.stepHeight
    );

    if (this.position.y <= floorY) {
      this.position.y = floorY;
      this.velocityY = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
  }
}
