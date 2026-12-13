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
    this.syncMusic();
    return this.muted;
  }

  private syncMusic(): void {
    // Handle intro music: play only in title mode
    const introShouldPlay = this.mode === 'title' && this.introMusic && !this.muted && !document.hidden;
    if (this.introMusic) {
      if (introShouldPlay) {
        const playPromise = this.introMusic.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      } else {
        this.introMusic.pause();
        this.introMusic.currentTime = 0;
      }
    }

    // Handle game music: play only in playing mode and not hidden
    const gameShouldPlay = this.mode === 'playing' && this.gameMusic && !this.muted && !document.hidden;
    if (this.gameMusic) {
      if (gameShouldPlay) {
        const playPromise = this.gameMusic.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      } else {
        this.gameMusic.pause();
        this.gameMusic.currentTime = 0;
      }
    }
  }

  playShot(): void {
    if (this.muted || !this.context || !this.sfxGain || !this.shotBuffer) return;
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }
    const source = this.context.createBufferSource();
    source.buffer = this.shotBuffer;
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    source.connect(this.sfxGain);
    source.start();
  }

  playReload(): void {
    if (this.muted || !this.context || !this.sfxGain || !this.reloadBuffer) return;
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }
    const source = this.context.createBufferSource();
    source.buffer = this.reloadBuffer;
    source.connect(this.sfxGain);
    source.start();
  }

  dispose(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.pauseMusic) {
      this.pauseMusic.pause();
      this.pauseMusic.src = '';
      this.pauseMusic = null;
    }
    if (this.context) {
      void this.context.close().catch(() => {});
      this.context = null;
      this.sfxGain = null;
    }
  }
}
