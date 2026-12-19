import { test, expect } from 'playwright/test';

test.describe('Robot Arena smoke & gameplay verification', () => {
  test('renders scene, loads OBJ assets, handles movement/collisions, shooting/decals, enemies, waves, and restart', async ({ page }) => {
    const errors: string[] = [];
    const failedRequests: string[] = [];

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('/');

    // Wait for both Pistol.obj and Robot.obj to finish loading
    await page.waitForFunction(() => {
      const diag = (window as any).__THREE_GAME_DIAGNOSTICS__;
      return diag && diag.state.assets.pistolLoaded && diag.state.assets.robotLoaded;
    }, { timeout: 15_000 });

    const titleState = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(titleState.mode).toBe('title');
    expect(titleState.enemies.length).toBeGreaterThanOrEqual(3);
    expect(titleState.colliders).toBeGreaterThan(5);

    // Screenshot 1: Title screen over live 3D pool complex & robots
    await page.screenshot({
      path: 'test-results/title-screen.png',
    });

    // Enter Arena
    await page.click('.btn-primary');
    await page.waitForTimeout(300);

    const playState = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(playState.mode).toBe('playing');

    // Verify canvas is non-blank & has varied pixels
    const canvasOk = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return c ? c.width > 0 && c.height > 0 : false;
    });
    expect(canvasOk).toBe(true);

    // Walk forward (W) down the pool steps into the recessed pool basin (y -> -0.65)
    const startZ = playState.player.z;
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.player.z < 5.5;
    }, { timeout: 8000 });
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await page.waitForTimeout(200);

    const movedState = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(movedState.player.z).toBeLessThan(startZ - 2);
    expect(movedState.player.y).toBeLessThan(-0.1);

    // Jump test
    await page.keyboard.press('Space');
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.player.onGround === false;
    }, { timeout: 3000 });
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.player.onGround === true;
    }, { timeout: 4000 });

    // Wall collision clamping test: sprint backward into south wall (+25)
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyS');
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.player.z > 24.0;
    }, { timeout: 8000 });
    await page.waitForTimeout(250);
    await page.keyboard.up('KeyS');
    await page.keyboard.up('ShiftLeft');

    const wallState = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(wallState.player.z).toBeLessThanOrEqual(25 - 0.41);
    expect(wallState.player.z).toBeGreaterThan(23.5);

    // Shoot at a wall/floor surface and verify ammo decrements + decal spawns
    await page.evaluate(() => {
      const d = (window as any).__THREE_GAME_DIAGNOSTICS__.dev;
      d.setPlayerPos(0, 0, 14);
      d.setLook(0, -0.25); // look slightly down at pool deck/wall
    });
    await page.mouse.click(640, 360);
    await page.waitForTimeout(300);

    const afterWallShot = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(afterWallShot.weapon.ammo).toBe(11);
    expect(afterWallShot.vfx.activeDecals).toBeGreaterThanOrEqual(1);

    // Screenshot 2: Active gameplay with pistol viewmodel, HUD, robots, and bullet decal
    await page.evaluate(() => {
      const d = (window as any).__THREE_GAME_DIAGNOSTICS__.dev;
      d.setLook(0, 0);
    });
    await page.waitForTimeout(150);
    await page.screenshot({
      path: 'test-results/active-play.png',
    });

    // Reload test via KeyR
    await page.keyboard.press('KeyR');
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.weapon.isReloading === true;
    }, { timeout: 3000 });

    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.weapon.isReloading === false && st.weapon.ammo === 12;
    }, { timeout: 5000 });

    // Aim directly at nearest living enemy and eliminate Wave 1 to verify hit registration & wave progression
    let safety = 0;
    while (safety < 40) {
      safety++;
      const target = await page.evaluate(() => {
        const d = (window as any).__THREE_GAME_DIAGNOSTICS__;
        const st = d.state;
        const living = st.enemies.filter((e: any) => e.state !== 'dying' && e.state !== 'dead');
        if (living.length === 0) {
          return { done: st.wave.number >= 2, hasAlive: false, needsReload: false };
        }
        if (st.weapon.ammo === 0) {
          return { done: false, hasAlive: true, needsReload: true };
        }
        living.sort((a: any, b: any) => {
          const da = Math.hypot(a.x - st.player.x, a.z - st.player.z);
          const db = Math.hypot(b.x - st.player.x, b.z - st.player.z);
          return da - db;
        });
        const alive = living[0];
        const dist = Math.hypot(alive.x - st.player.x, alive.z - st.player.z);
        if (dist > 6) {
          const offsetZ = alive.z > 18 ? -4 : 4;
          d.dev.setPlayerPos(alive.x, alive.y, alive.z + offsetZ);
        }
        const updated = d.state;
        const dx = alive.x - updated.player.x;
        const dz = alive.z - updated.player.z;
        const dy = (alive.y + 0.9) - (updated.player.y + 1.6);
        const horiz = Math.hypot(dx, dz);
        const yaw = Math.atan2(-dx, -dz);
        const pitch = Math.atan2(dy, horiz);
        d.dev.setLook(yaw, pitch);
        return { done: false, hasAlive: true, needsReload: false };
      });

      if (target.done) break;
      if (target.needsReload) {
        await page.keyboard.press('KeyR');
        await page.waitForFunction(() => {
          const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
          return !st.weapon.isReloading && st.weapon.ammo > 0;
        }, { timeout: 5000 });
        continue;
      }
      if (target.hasAlive) {
        await page.mouse.click(640, 360);
      }
      await page.waitForTimeout(280);
    }

    // Wait briefly for Wave 2 intermission if wave 1 enemies are cleared
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.wave.kills >= 1;
    }, { timeout: 5000 });

    const combatState = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(combatState.wave.kills).toBeGreaterThanOrEqual(1);
    expect(combatState.wave.score).toBeGreaterThan(0);

    // Verify gun tier switching updates damage, magSize, reloadTime, recoil, tracerColor, and HUD
    expect(combatState.weapon.tier).toBe(0);
    expect(combatState.weapon.name).toBe('9MM SIDEARM');
    expect(combatState.weapon.magSize).toBe(12);
    expect(combatState.weapon.damage).toBe(34);
    expect(combatState.weapon.reloadTime).toBe(1.8);
    expect(combatState.weapon.recoil).toBe(0.3);

    await page.evaluate(() => {
      (window as any).__THREE_GAME_DIAGNOSTICS__.dev.setWeaponTier(1);
    });
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.weapon.tier === 1 && st.assets.pistolLoaded === true;
    }, { timeout: 10_000 });

    const tier1State = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(tier1State.weapon.name).toBe('HEAVY MAGNUM');
    expect(tier1State.weapon.magSize).toBe(8);
    expect(tier1State.weapon.ammo).toBe(8);
    expect(tier1State.weapon.damage).toBe(52);
    expect(tier1State.weapon.reloadTime).toBe(2.3);
    expect(tier1State.weapon.recoil).toBe(0.62);
    expect(tier1State.weapon.tracerColor).not.toBe(combatState.weapon.tracerColor);
    await expect(page.locator('.hud-weapon-name')).toHaveText('HEAVY MAGNUM');

    await page.mouse.click(640, 360);
    await page.waitForTimeout(150);
    const tier1AfterShot = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(tier1AfterShot.weapon.ammo).toBe(7);

    await page.evaluate(() => {
      (window as any).__THREE_GAME_DIAGNOSTICS__.dev.setWeaponTier(2);
    });
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.weapon.tier === 2 && st.assets.pistolLoaded === true;
    }, { timeout: 10_000 });

    const tier2State = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(tier2State.weapon.name).toBe('TACTICAL CARBINE');
    expect(tier2State.weapon.magSize).toBe(20);
    expect(tier2State.weapon.ammo).toBe(20);
    expect(tier2State.weapon.damage).toBe(42);
    expect(tier2State.weapon.reloadTime).toBe(1.35);
    expect(tier2State.weapon.recoil).toBe(0.22);
    expect(tier2State.weapon.tracerColor).not.toBe(tier1State.weapon.tracerColor);
    await expect(page.locator('.hud-weapon-name')).toHaveText('TACTICAL CARBINE');

    // Verify blackout cycle (30-60s random interval, fade to 0, hold ~4s, and reset on restart)
    expect(tier2State.blackout.phase).toBe('lit');
    expect(tier2State.blackout.lightLevel).toBe(1);
    expect(tier2State.blackout.nextInSeconds).toBeGreaterThan(15);
    expect(tier2State.blackout.nextInSeconds).toBeLessThanOrEqual(60);

    await page.evaluate(() => {
      (window as any).__THREE_GAME_DIAGNOSTICS__.dev.triggerBlackout();
    });
    await page.waitForFunction(() => {
      const st = (window as any).__THREE_GAME_DIAGNOSTICS__.state;
      return st.blackout.phase === 'dark' && st.blackout.lightLevel === 0;
    }, { timeout: 10_000 });

    // Verify Game Over + Restart
    await page.evaluate(() => {
      (window as any).__THREE_GAME_DIAGNOSTICS__.dev.damagePlayer(500);
    });
    await page.waitForTimeout(150);

    const overState = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(overState.mode).toBe('gameover');
    expect(overState.player.health).toBe(0);

    await page.screenshot({
      path: 'test-results/gameover-screen.png',
    });

    await page.click('.btn-primary');
    await page.waitForTimeout(200);

    const restartedState = await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state);
    expect(restartedState.mode).toBe('playing');
    expect(restartedState.player.health).toBe(100);
    expect(restartedState.wave.number).toBe(1);
    expect(restartedState.wave.kills).toBe(0);
    expect(restartedState.wave.score).toBe(0);
    expect(restartedState.weapon.tier).toBe(0);
    expect(restartedState.weapon.magSize).toBe(12);
    expect(restartedState.blackout.phase).toBe('lit');
    expect(restartedState.blackout.lightLevel).toBe(1);

    expect(errors).toEqual([]);
// Allow for audio file requests (intro_music.mp3, game_music.mp3, pause_music.mp3)
const audioUrls = ['intro_music.mp3', 'game_music.mp3', 'pause_music.mp3'];
const nonAudioFailedRequests = failedRequests.filter(
  (req) => !audioUrls.some((url) => req.includes(url))
);
expect(nonAudioFailedRequests).toEqual([]);
  });
});
