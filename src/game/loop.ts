import { CONFIG } from './config';

export function startLoop(callback: (delta: number, elapsed: number) => void): () => void {
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let running = true;

  function animate(now: number): void {
    if (!running) return;
    rafId = requestAnimationFrame(animate);

    const rawDelta = (now - lastTime) / 1000;
    lastTime = now;
    const delta = Math.min(Math.max(rawDelta, 0), CONFIG.render.maxDelta);
    elapsed += delta;
    callback(delta, elapsed);
  }

  rafId = requestAnimationFrame(animate);

  return () => {
    running = false;
    cancelAnimationFrame(rafId);
  };
}

export default startLoop;
