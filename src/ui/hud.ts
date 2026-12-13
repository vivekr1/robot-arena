export type GameScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

export interface HudSnapshot {
  mode: GameScreenMode;
  health: number;
  maxHealth: number;
  damageFlash: number;
  weaponName: string;
  ammo: number;
  magSize: number;
  isReloading: boolean;
  reloadProgress: number;
  wave: number;
  phase: 'active' | 'intermission';
  intermissionRemaining: number;
  remainingEnemies: number;
  kills: number;
  score: number;
}

export class GameHud {
  private readonly root: HTMLDivElement;
  private readonly vignette: HTMLDivElement;
  private readonly waveEl: HTMLDivElement;
  private readonly hostilesEl: HTMLDivElement;
  private readonly scoreEl: HTMLDivElement;
  private readonly healthValueEl: HTMLDivElement;
  private readonly healthFillEl: HTMLDivElement;
  private readonly weaponNameEl: HTMLDivElement;
  private readonly ammoEl: HTMLDivElement;
  private readonly reloadEl: HTMLDivElement;
  private readonly crosshairEl: HTMLDivElement;
  private readonly bannerEl: HTMLDivElement;

  private readonly overlayEl: HTMLDivElement;
  private readonly eyebrowEl: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly descEl: HTMLDivElement;
  private readonly statsEl: HTMLDivElement;
  private readonly controlsEl: HTMLDivElement;
  private readonly primaryBtn: HTMLButtonElement;
  private readonly secondaryBtn: HTMLButtonElement;

  private hitMarkerTimer = 0;
  private bannerTimer = 0;
  private currentMode: GameScreenMode = 'title';

  constructor(
    container: HTMLElement,
    private readonly handlers: {
      onStartOrResume: () => void;
      onRestart: () => void;
    }
  ) {
    this.root = document.createElement('div');
    this.root.className = 'hud-layer';
    this.root.innerHTML = `
      <div class="damage-vignette"></div>
      <div class="hud-top-left">
        <div class="hud-wave">WAVE 01</div>
        <div class="hud-subline hud-hostiles">HOSTILES: 0</div>
        <div class="hud-subline hud-score">SCORE: 0 · KILLS: 0</div>
      </div>
      <div class="hud-bottom-left">
        <div class="hud-health-row">
          <span class="hud-label">INTEGRITY</span>
          <span class="hud-health-value">100</span>
        </div>
        <div class="hud-bar-track"><div class="hud-bar-fill"></div></div>
      </div>
      <div class="hud-bottom-right">
        <div class="hud-label hud-weapon-name">9MM SIDEARM</div>
        <div class="hud-ammo">12 <span class="hud-ammo-max">/ 12</span></div>
        <div class="hud-reload-status"></div>
      </div>
      <div class="crosshair">
        <div class="crosshair-tick top"></div>
        <div class="crosshair-tick bottom"></div>
        <div class="crosshair-tick left"></div>
        <div class="crosshair-tick right"></div>
        <div class="crosshair-dot"></div>
      </div>
      <div class="wave-banner"></div>
    `;

    this.overlayEl = document.createElement('div');
    this.overlayEl.className = 'overlay-screen';
    this.overlayEl.innerHTML = `
      <div class="overlay-card">
        <div class="overlay-eyebrow">SECTOR 04 // DRAINED POOL COMPLEX</div>
        <div class="overlay-title">Robot ARENA</div>
        <div class="overlay-desc">Autonomous security units have breached the indoor pool hall. Hold the deck and clear each wave.</div>
        <div class="overlay-stats" style="display:none"></div>
        <div class="controls-list">
          <strong>WASD</strong> Move · <strong>SHIFT</strong> Sprint · <strong>SPACE</strong> Jump<br>
          <strong>MOUSE</strong> Aim · <strong>LEFT CLICK</strong> Fire · <strong>R</strong> Reload · <strong>ESC</strong> Pause
        </div>
        <div class="btn-row">
          <button type="button" class="btn-primary">Enter Arena</button>
          <button type="button" class="btn-secondary" style="display:none">Restart</button>
        </div>
      </div>
    `;

    container.appendChild(this.root);
    container.appendChild(this.overlayEl);

    this.vignette = this.root.querySelector('.damage-vignette')!;
    this.waveEl = this.root.querySelector('.hud-wave')!;
    this.hostilesEl = this.root.querySelector('.hud-hostiles')!;
    this.scoreEl = this.root.querySelector('.hud-score')!;
    this.healthValueEl = this.root.querySelector('.hud-health-value')!;
    this.healthFillEl = this.root.querySelector('.hud-bar-fill')!;
    this.weaponNameEl = this.root.querySelector('.hud-weapon-name')!;
    this.ammoEl = this.root.querySelector('.hud-ammo')!;
    this.reloadEl = this.root.querySelector('.hud-reload-status')!;
    this.crosshairEl = this.root.querySelector('.crosshair')!;
    this.bannerEl = this.root.querySelector('.wave-banner')!;

    this.eyebrowEl = this.overlayEl.querySelector('.overlay-eyebrow')!;
    this.titleEl = this.overlayEl.querySelector('.overlay-title')!;
    this.descEl = this.overlayEl.querySelector('.overlay-desc')!;
    this.statsEl = this.overlayEl.querySelector('.overlay-stats')!;
    this.controlsEl = this.overlayEl.querySelector('.controls-list')!;
    this.primaryBtn = this.overlayEl.querySelector('.btn-primary')!;
    this.secondaryBtn = this.overlayEl.querySelector('.btn-secondary')!;

    this.primaryBtn.addEventListener('click', () => {
      this.primaryBtn.blur();
      if (this.currentMode === 'gameover') {
        this.handlers.onRestart();
      } else {
        this.handlers.onStartOrResume();
      }
    });

    this.secondaryBtn.addEventListener('click', () => {
      this.secondaryBtn.blur();
      this.handlers.onRestart();
    });
  }

  triggerHitMarker(): void {
    this.hitMarkerTimer = 0.12;
    this.crosshairEl.classList.add('hit');
  }

  showWaveBanner(wave: number): void {
    this.bannerEl.textContent = `WAVE ${String(wave).padStart(2, '0')} — HOSTILES INBOUND`;
    this.bannerEl.classList.add('visible');
    this.bannerTimer = 2.2;
  }

  setMode(mode: GameScreenMode, snapshot: HudSnapshot): void {
    this.currentMode = mode;

    if (mode === 'playing') {
      this.overlayEl.classList.add('hidden');
      return;
    }

    this.overlayEl.classList.remove('hidden');

    if (mode === 'title') {
      this.eyebrowEl.textContent = 'SECTOR 04 // DRAINED POOL COMPLEX';
      this.titleEl.textContent = 'Robot ARENA';
      this.descEl.textContent = 'Autonomous security units have breached the abandoned pool hall. Hold the deck and clear each wave.';
      this.statsEl.style.display = 'none';
      this.controlsEl.style.display = 'block';
      this.primaryBtn.textContent = 'Enter Arena';
      this.secondaryBtn.style.display = 'none';
    } else if (mode === 'paused') {
      this.eyebrowEl.textContent = `WAVE ${String(snapshot.wave).padStart(2, '0')} // PAUSED`;
      this.titleEl.textContent = 'HOLDING POSITION';
      this.descEl.textContent = 'Pointer lock released. Click Resume to return to combat or Restart to reset the sector.';
      this.statsEl.style.display = 'grid';
      this.renderStats(snapshot);
      this.controlsEl.style.display = 'block';
      this.primaryBtn.textContent = 'Resume';
      this.secondaryBtn.style.display = 'block';
      this.secondaryBtn.textContent = 'Restart';
    } else {
      this.eyebrowEl.textContent = 'SIGNAL LOST // UNIT OFFLINE';
      this.titleEl.textContent = 'OVERRUN';
      this.descEl.textContent = 'You were overwhelmed inside the pool complex. Ready for another run.';
      this.statsEl.style.display = 'grid';
      this.renderStats(snapshot);
      this.controlsEl.style.display = 'none';
      this.primaryBtn.textContent = 'Play Again';
      this.secondaryBtn.style.display = 'none';
    }
  }

  private renderStats(s: HudSnapshot): void {
    this.statsEl.innerHTML = `
      <div class="stat-box"><div class="hud-label">WAVE</div><div class="stat-value">${s.wave}</div></div>
      <div class="stat-box"><div class="hud-label">KILLS</div><div class="stat-value">${s.kills}</div></div>
      <div class="stat-box"><div class="hud-label">SCORE</div><div class="stat-value">${s.score}</div></div>
    `;
  }

  update(delta: number, snapshot: HudSnapshot): void {
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - delta);
      if (this.hitMarkerTimer <= 0) this.crosshairEl.classList.remove('hit');
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - delta);
      if (this.bannerTimer <= 0) this.bannerEl.classList.remove('visible');
    }

    this.vignette.style.opacity = String(Math.min(1, snapshot.damageFlash * 0.9));
    this.waveEl.textContent = `WAVE ${String(snapshot.wave).padStart(2, '0')}`;
    this.hostilesEl.textContent =
      snapshot.phase === 'intermission'
        ? `NEXT WAVE IN ${snapshot.intermissionRemaining.toFixed(1)}S`
        : `HOSTILES: ${snapshot.remainingEnemies}`;
    this.scoreEl.textContent = `SCORE: ${snapshot.score} · KILLS: ${snapshot.kills}`;

    const hpPct = Math.max(0, Math.min(100, (snapshot.health / snapshot.maxHealth) * 100));
    this.healthValueEl.textContent = `${Math.ceil(snapshot.health)}`;
    this.healthFillEl.style.width = `${hpPct}%`;
    if (hpPct <= 30) {
      this.healthFillEl.style.backgroundColor = '#d4544c';
    } else if (hpPct <= 60) {
      this.healthFillEl.style.backgroundColor = '#d4a652';
    } else {
      this.healthFillEl.style.backgroundColor = '#67c9be';
    }

    this.weaponNameEl.textContent = snapshot.weaponName;
    this.ammoEl.innerHTML = `${snapshot.ammo} <span class="hud-ammo-max">/ ${snapshot.magSize}</span>`;
    if (snapshot.isReloading) {
      this.reloadEl.textContent = `RELOADING ${Math.round(snapshot.reloadProgress * 100)}%`;
    } else if (snapshot.ammo === 0) {
      this.reloadEl.textContent = 'EMPTY — PRESS R';
    } else if (snapshot.ammo <= Math.ceil(snapshot.magSize * 0.25)) {
      this.reloadEl.textContent = 'LOW AMMO';
    } else {
      this.reloadEl.textContent = '';
    }
  }
}
