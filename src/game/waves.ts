import { CONFIG, EnemyTierKey, WaveConfig } from './config';
import { Enemy, resetEnemyIds } from './enemy';
import { Player } from './player';

export type WavePhase = 'active' | 'intermission';

export class WaveManager {
  waveNumber = 1;
  phase: WavePhase = 'active';
  intermissionRemaining = 0;
  kills = 0;
  score = 0;

  readonly enemies: Enemy[] = [];
  private readonly enemyMap = new Map<number, Enemy>();
  private spawnQueue: EnemyTierKey[] = [];
  private spawnTimer = 0;
  private currentSpawnInterval = 0.8;
  private spawnCursor = 0;

  private onWaveStartCb?: (wave: number) => void;
  private onKillCb?: (enemy: Enemy) => void;

  constructor(callbacks?: { onWaveStart?: (wave: number) => void; onKill?: (enemy: Enemy) => void }) {
    this.onWaveStartCb = callbacks?.onWaveStart;
    this.onKillCb = callbacks?.onKill;
  }

  get livingCount(): number {
    let count = 0;
    for (const e of this.enemies) {
      if (e.isAlive) count++;
    }
    return count;
  }

  get remainingInWave(): number {
    return this.livingCount + this.spawnQueue.length;
  }

  getEnemyById(id: number): Enemy | undefined {
    return this.enemyMap.get(id);
  }

  reset(playerPos: { x: number; y: number; z: number }): void {
    this.enemies.length = 0;
    this.enemyMap.clear();
    resetEnemyIds();
    this.waveNumber = 1;
    this.kills = 0;
    this.score = 0;
    this.spawnCursor = 0;
    this.startWave(1, playerPos, true);
  }

  private getWaveDefinition(wave: number): WaveConfig {
    const defs = CONFIG.waves.definitions;
    if (wave <= defs.length) {
      return defs[wave - 1] as WaveConfig;
    }
    const extra = wave - defs.length;
    return {
      waveNumber: wave,
      spawnInterval: Math.max(0.35, 0.6 - extra * 0.04),
      entries: [
        { tier: 'tier1', count: 5 + extra },
        { tier: 'tier2', count: 3 + extra },
        { tier: 'tier3', count: 2 + Math.floor(extra / 2) },
      ],
    } as WaveConfig;
  }

  private startWave(
    wave: number,
    playerPos: { x: number; y: number; z: number },
    immediateInitialSpawns: boolean
  ): void {
    this.waveNumber = wave;
    this.phase = 'active';
    const def = this.getWaveDefinition(wave);
    this.currentSpawnInterval = def.spawnInterval;
    this.spawnQueue = [];

    for (const entry of def.entries) {
      for (let i = 0; i < entry.count; i++) {
        this.spawnQueue.push(entry.tier);
      }
    }

    // Spawn initial enemies immediately so the arena is populated right away
    const burst = immediateInitialSpawns ? Math.min(3, this.spawnQueue.length) : Math.min(2, this.spawnQueue.length);
    for (let i = 0; i < burst; i++) {
      const tier = this.spawnQueue.shift();
      if (tier) this.spawnOne(tier, playerPos);
    }
    this.spawnTimer = this.currentSpawnInterval;
    this.onWaveStartCb?.(wave);
  }

  private pickSpawnPoint(playerPos: { x: number; y: number; z: number }): readonly [number, number, number] {
    const pts = CONFIG.arena.spawnPoints;
    // Cycle through spawn points while avoiding the closest point to the player
    for (let attempt = 0; attempt < pts.length; attempt++) {
      const idx = (this.spawnCursor + attempt) % pts.length;
      const pt = pts[idx];
      const dist = Math.hypot(pt[0] - playerPos.x, pt[2] - playerPos.z);
      if (dist >= 7.5) {
        this.spawnCursor = (idx + 1) % pts.length;
        return [pt[0], pt[1], pt[2]] as readonly [number, number, number];
      }
    }
    const fallback = pts[this.spawnCursor % pts.length];
    this.spawnCursor = (this.spawnCursor + 1) % pts.length;
    return [fallback[0], fallback[1], fallback[2]] as readonly [number, number, number];
  }

  private spawnOne(tier: EnemyTierKey, playerPos: { x: number; y: number; z: number }): void {
    const [sx, sy, sz] = this.pickSpawnPoint(playerPos);
    const enemy = new Enemy(tier, sx, sy, sz);
    this.enemies.push(enemy);
    this.enemyMap.set(enemy.id, enemy);
  }

  registerHit(enemyId: number, damage: number): { hit: boolean; killed: boolean; enemy?: Enemy } {
    const enemy = this.enemyMap.get(enemyId);
    if (!enemy || !enemy.isAlive) {
      return { hit: false, killed: false };
    }
    const killed = enemy.hit(damage);
    if (killed) {
      this.kills += 1;
      this.score += enemy.scoreValue;
      this.onKillCb?.(enemy);
    }
    return { hit: true, killed, enemy };
  }

  update(delta: number, player: Player): void {
    // Update all active & dying enemies
    for (const enemy of this.enemies) {
      enemy.update(delta, player, this.enemies);
    }

    // Remove fully dead enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].state === 'dead') {
        this.enemyMap.delete(this.enemies[i].id);
        this.enemies.splice(i, 1);
      }
    }

    if (player.isDead) return;

    if (this.phase === 'active') {
      if (this.spawnQueue.length > 0 && this.livingCount < CONFIG.waves.maxActiveEnemies) {
        this.spawnTimer -= delta;
        if (this.spawnTimer <= 0) {
          const nextTier = this.spawnQueue.shift();
          if (nextTier) this.spawnOne(nextTier, player.position);
          this.spawnTimer = this.currentSpawnInterval;
        }
      } else if (this.spawnQueue.length === 0 && this.livingCount === 0) {
        this.phase = 'intermission';
        this.intermissionRemaining = CONFIG.waves.intermissionDuration;
      }
    } else {
      this.intermissionRemaining -= delta;
      if (this.intermissionRemaining <= 0) {
        this.startWave(this.waveNumber + 1, player.position, false);
      }
    }
  }
}
