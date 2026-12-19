import { CONFIG } from './config';

export type BlackoutPhase = 'lit' | 'fading_out' | 'dark' | 'fading_in';

/**
 * Schedules random power-outage blackouts every 30-60s during gameplay,
 * smoothly dimming the arena to pitch black for ~4s before restoring lights.
 */
export class BlackoutController {
  private currentPhase: BlackoutPhase = 'lit';
  private timer = 0;
  private level = 1;

  constructor() {
    this.reset();
  }

  get phase(): BlackoutPhase { return this.currentPhase; }
  get lightLevel(): number { return this.level; }
  get nextInSeconds(): number {
    return this.currentPhase === 'lit' ? Math.max(0, this.timer) : 0;
  }

  private randomInterval(): number {
    const { minInterval, maxInterval } = CONFIG.blackout;
    return minInterval + Math.random() * (maxInterval - minInterval);
  }

  reset(): void {
    this.currentPhase = 'lit';
    this.level = 1;
    this.timer = this.randomInterval();
  }

  triggerNow(): void {
    if (this.currentPhase === 'lit') {
      this.currentPhase = 'fading_out';
      this.timer = CONFIG.blackout.fadeOutDuration;
    }
  }

  update(delta: number, active: boolean): number {
    if (!active) return this.level;

    const cfg = CONFIG.blackout;
    this.timer -= delta;

    if (this.currentPhase === 'lit') {
      this.level = 1;
      if (this.timer <= 0) {
        this.currentPhase = 'fading_out';
        this.timer = cfg.fadeOutDuration;
      }
    } else if (this.currentPhase === 'fading_out') {
      const t = Math.max(0, Math.min(1, this.timer / cfg.fadeOutDuration));
      this.level = t * t;
      if (this.timer <= 0) {
        this.currentPhase = 'dark';
        this.level = 0;
        this.timer = cfg.holdDuration;
      }
    } else if (this.currentPhase === 'dark') {
      this.level = 0;
      if (this.timer <= 0) {
        this.currentPhase = 'fading_in';
        this.timer = cfg.fadeInDuration;
      }
    } else if (this.currentPhase === 'fading_in') {
      const progress = 1 - Math.max(0, Math.min(1, this.timer / cfg.fadeInDuration));
      this.level = progress * progress;
      if (this.timer <= 0) {
        this.currentPhase = 'lit';
        this.level = 1;
        this.timer = this.randomInterval();
      }
    }

    return this.level;
  }
}
