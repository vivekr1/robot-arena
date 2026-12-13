export class KeyboardState {
  private readonly keys = new Map<string, boolean>();
  private jumpBuffered = false;

  constructor() {
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyR']) {
      this.keys.set(code, false);
    }

    window.addEventListener('keydown', (e) => {
      if (this.keys.has(e.code)) {
        this.keys.set(e.code, true);
      }
      if (e.code === 'Space' && !e.repeat) {
        this.jumpBuffered = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      if (this.keys.has(e.code)) {
        this.keys.set(e.code, false);
      }
    });

    window.addEventListener('blur', () => this.resetAll());
  }

  isDown(code: string): boolean {
    return this.keys.get(code) === true;
  }

  consumeJump(): boolean {
    const queued = this.jumpBuffered || this.isDown('Space');
    this.jumpBuffered = false;
    return queued;
  }

  resetAll(): void {
    this.keys.forEach((_, key) => this.keys.set(key, false));
    this.jumpBuffered = false;
  }
}

export const keyboard = new KeyboardState();
