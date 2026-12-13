import { CONFIG, EnemyTierKey } from './config';
import { getGroundHeight, resolveHorizontalCollision } from './collision';
import { Player } from './player';

export type EnemyState = 'idle' | 'moving' | 'attacking' | 'dying' | 'dead';

let nextEnemyId = 1;

export class Enemy {
  readonly id: number;
  readonly tier: EnemyTierKey;
  readonly maxHealth: number;
  health: number;
  state: EnemyState = 'moving';

  position: { x: number; y: number; z: number };
  yaw = 0;
  walkCycle = 0;
  hitFlashTimer = 0;
  attackPulse = 0;
  deathProgress = 0;

  private attackCooldownTimer = 0;
  private deathTimer = 0;
  private strafeSign: number;

  constructor(tier: EnemyTierKey, x: number, y: number, z: number) {
    this.id = nextEnemyId++;
    this.tier = tier;
    const cfg = CONFIG.enemies[tier];
    this.maxHealth = cfg.health;
    this.health = cfg.health;
    this.position = { x, y, z };
    this.strafeSign = this.id % 2 === 0 ? 1 : -1;
    this.attackCooldownTimer = cfg.attackCooldown * 0.4;
  }

  get isAlive(): boolean {
    return this.state !== 'dying' && this.state !== 'dead';
  }

  get scoreValue(): number {
    return CONFIG.enemies[this.tier].scoreValue;
  }

  hit(damage: number): boolean {
    if (!this.isAlive) return false;
    this.health = Math.max(0, this.health - damage);
    this.hitFlashTimer = CONFIG.enemies.hitFlashDuration;

    if (this.health <= 0) {
      this.state = 'dying';
      this.deathTimer = 0;
      this.deathProgress = 0;
      return true;
    }
    return false;
  }

  update(delta: number, player: Player, allEnemies: readonly Enemy[]): void {
    if (this.state === 'dead') return;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - delta);
    }
    if (this.attackPulse > 0) {
      this.attackPulse = Math.max(0, this.attackPulse - delta * 4.5);
    }

    if (this.state === 'dying') {
      this.deathTimer += delta;
      this.deathProgress = Math.min(1, this.deathTimer / CONFIG.enemies.deathDuration);
      if (this.deathProgress >= 1) {
        this.state = 'dead';
      }
      return;
    }

    if (player.isDead) {
      this.state = 'idle';
      return;
    }

    const cfg = CONFIG.enemies[this.tier];
    const radius = CONFIG.enemies.radius * cfg.scale;
    const height = CONFIG.enemies.height * cfg.scale;

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // Smoothly turn Robot.obj (+Z forward) toward player
    if (dist > 0.001) {
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, delta * 8);
    }

    // Separation steering from nearby living enemies
    let sepX = 0;
    let sepZ = 0;
    const sepRadius = CONFIG.enemies.separationRadius;
    for (const other of allEnemies) {
      if (other.id === this.id || !other.isAlive) continue;
      const ox = this.position.x - other.position.x;
      const oz = this.position.z - other.position.z;
      const d = Math.hypot(ox, oz);
      if (d > 0.001 && d < sepRadius) {
        const weight = (sepRadius - d) / sepRadius;
        sepX += (ox / d) * weight;
        sepZ += (oz / d) * weight;
      }
    }

    if (dist <= cfg.attackRange) {
      this.state = 'attacking';
      this.attackCooldownTimer += delta;
      if (this.attackCooldownTimer >= cfg.attackCooldown) {
        this.attackCooldownTimer = 0;
        this.attackPulse = 1.0;
        player.takeDamage(cfg.damage);
      }

      // Gentle separation even while attacking so robots don't stack
      if (sepX !== 0 || sepZ !== 0) {
        const res = resolveHorizontalCollision(
          this.position.x + sepX * CONFIG.enemies.separationStrength * delta * 0.5,
          this.position.y,
          this.position.z + sepZ * CONFIG.enemies.separationStrength * delta * 0.5,
          radius,
          height,
          CONFIG.player.stepHeight
        );
        this.position.x = res.x;
        this.position.z = res.z;
      }
    } else {
      this.state = 'moving';
      this.attackCooldownTimer = Math.min(this.attackCooldownTimer + delta * 0.5, cfg.attackCooldown * 0.8);

      const dirX = dx / dist;
      const dirZ = dz / dist;
      let moveX = dirX * cfg.moveSpeed + sepX * CONFIG.enemies.separationStrength;
      let moveZ = dirZ * cfg.moveSpeed + sepZ * CONFIG.enemies.separationStrength;

      const tryX = this.position.x + moveX * delta;
      const tryZ = this.position.z + moveZ * delta;
      let res = resolveHorizontalCollision(
        tryX,
        this.position.y,
        tryZ,
        radius,
        height,
        CONFIG.player.stepHeight
      );

      // If blocked by a pillar or crate, add a tangential slide nudge so robots go around obstacles
      if (res.collided) {
        const tangX = -dirZ * this.strafeSign * cfg.moveSpeed * 0.85;
        const tangZ = dirX * this.strafeSign * cfg.moveSpeed * 0.85;
        res = resolveHorizontalCollision(
          res.x + tangX * delta,
          this.position.y,
          res.z + tangZ * delta,
          radius,
          height,
          CONFIG.player.stepHeight
        );
      }

      this.position.x = res.x;
      this.position.z = res.z;
      this.walkCycle += delta * cfg.moveSpeed * 2.4;
    }

    // Snap smoothly onto deck / pool steps / basin floor
    const groundY = getGroundHeight(
      this.position.x,
      this.position.z,
      radius * 0.8,
      this.position.y,
      CONFIG.player.stepHeight
    );
    this.position.y += (groundY - this.position.y) * Math.min(1, delta * 14);
  }
}

export function resetEnemyIds(): void {
  nextEnemyId = 1;
}
