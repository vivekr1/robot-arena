import { CONFIG } from './config';

export type AudioScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

/**
 * Manages weapon SFX via Web Audio API and streaming pause music via HTMLAudioElement.
 * Buffers are preloaded once at startup and unlocked on the first user gesture.
 */
export class AudioManager {
  private context: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private shotBuffer: AudioBuffer | null = null;
  private reloadBuffer: AudioBuffer | null = null;
  private pauseMusic: HTMLAudioElement | null = null;
  private introMusic: HTMLAudioElement | null = null;
  private gameMusic: HTMLAudioElement | null = null;

  private mode: AudioScreenMode = 'title';
  private muted = false;
  private disposed = false;

  constructor() {
    this.initAudioContext();
    this.initPauseMusic();
    this.initIntroMusic();
    this.initGameMusic();

    const onGesture = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', onGesture, { once: true });
    window.addEventListener('keydown', onGesture, { once: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private initAudioContext(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.context = new AudioCtx();
    this.sfxGain = this.context.createGain();
    this.sfxGain.gain.value = CONFIG.audio.masterVolume * CONFIG.audio.sfxVolume;
    this.sfxGain.connect(this.context.destination);

    void this.loadSfxBuffer(CONFIG.audio.shotUrl).then((buf) => {
      if (!this.disposed) this.shotBuffer = buf;
    });
    void this.loadSfxBuffer(CONFIG.audio.reloadUrl).then((buf) => {
      if (!this.disposed) this.reloadBuffer = buf;
    });
  }

  private initPauseMusic(): void {
    const audio = new Audio(CONFIG.audio.pauseMusicUrl);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = CONFIG.audio.masterVolume * CONFIG.audio.musicVolume;
    this.pauseMusic = audio;
  }

  private initIntroMusic(): void {
    const audio = new Audio(CONFIG.audio.introMusicUrl);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = CONFIG.audio.masterVolume * CONFIG.audio.musicVolume;
    this.introMusic = audio;
  }

  private initGameMusic(): void {
    const audio = new Audio(CONFIG.audio.gameMusicUrl);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = CONFIG.audio.masterVolume * CONFIG.audio.musicVolume;
    this.gameMusic = audio;
  }

  private async loadSfxBuffer(url: string): Promise<AudioBuffer | null> {
    if (!this.context) return null;
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const arrayBuf = await response.arrayBuffer();
      return await this.context.decodeAudioData(arrayBuf);
    } catch {
      return null;
    }
  }

  private readonly handleVisibilityChange = (): void => {
    this.syncMusic();
  };

  unlock(): void {
    if (this.context && this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }
    this.syncMusic();
  }

  setMode(mode: AudioScreenMode): void {
    this.mode = mode;
    if (mode === 'gameover' && this.pauseMusic) {
      this.pauseMusic.pause();
      this.pauseMusic.currentTime = 0;
    }
    this.syncMusic();
  }

  resetMusic(): void {
    if (this.pauseMusic) {
      this.pauseMusic.pause();
      this.pauseMusic.currentTime = 0;
    }
    if (this.introMusic) {
      this.introMusic.pause();
      this.introMusic.currentTime = 0;
    }
    if (this.gameMusic) {
      this.gameMusic.pause();
      this.gameMusic.currentTime = 0;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.sfxGain && this.context) {
      this.sfxGain.gain.setValueAtTime(
        this.muted ? 0 : CONFIG.audio.masterVolume * CONFIG.audio.sfxVolume,
        this.context.currentTime
      );
    }
    if (this.pauseMusic) {
      this.pauseMusic.muted = this.muted;
    }
    if (this.introMusic) {
      this.introMusic.muted = this.muted;
    }
    if (this.gameMusic) {
      this.gameMusic.muted = this.muted;
    }
    this.syncMusic();
    return this.muted;
  }

  private syncMusicTrack(track: HTMLAudioElement | null, shouldPlay: boolean): void {
    if (!track) return;
    if (shouldPlay) {
      const playPromise = track.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } else {
      track.pause();
      track.currentTime = 0;
    }
  }

  private syncMusic(): void {
    const active = !this.muted && !document.hidden;
    this.syncMusicTrack(this.introMusic, active && this.mode === 'title');
    this.syncMusicTrack(this.gameMusic, active && this.mode === 'playing');
    this.syncMusicTrack(this.pauseMusic, active && this.mode === 'paused');
  }

  playShot(tierIndex = 0): void {
    if (this.muted || !this.context || !this.sfxGain) return;
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }

    if (this.shotBuffer) {
      const source = this.context.createBufferSource();
      source.buffer = this.shotBuffer;
      const tierPitch = tierIndex === 1 ? 0.82 : tierIndex === 2 ? 1.08 : 1.0;
      source.playbackRate.value = tierPitch * (0.97 + Math.random() * 0.06);
      source.connect(this.sfxGain);
      source.start();
      return;
    }

    this.playSynthShot(tierIndex);
  }

  playReload(): void {
    if (this.muted || !this.context || !this.sfxGain) return;
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }

    if (this.reloadBuffer) {
      const source = this.context.createBufferSource();
      source.buffer = this.reloadBuffer;
      source.connect(this.sfxGain);
      source.start();
      return;
    }

    this.playSynthReload();
  }

  private playSynthShot(tierIndex: number): void {
    if (!this.context || !this.sfxGain) return;
    const ctx = this.context;
    const now = ctx.currentTime;

    // Punchy low-end transient
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    const startFreq = tierIndex === 1 ? 150 : tierIndex === 2 ? 220 : 185;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    oscGain.gain.setValueAtTime(0.65, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);

    // Filtered noise crack
    const duration = tierIndex === 1 ? 0.18 : 0.12;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const noiseBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.32));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = tierIndex === 1 ? 950 : tierIndex === 2 ? 1550 : 1250;
    filter.Q.value = 0.8;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.75, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxGain);
    noise.start(now);
  }

  private playSynthReload(): void {
    if (!this.context || !this.sfxGain) return;
    const ctx = this.context;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(760, now + 0.08);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  dispose(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    for (const track of [this.pauseMusic, this.introMusic, this.gameMusic]) {
      if (track) {
        track.pause();
        track.src = '';
      }
    }
    this.pauseMusic = null;
    this.introMusic = null;
    this.gameMusic = null;
    if (this.context) {
      void this.context.close().catch(() => {});
      this.context = null;
      this.sfxGain = null;
    }
  }
}
