/// <reference types="vite/client" />
import * as THREE from 'three';
import './style.css';

import scene from './render/scene';
import renderer from './render/renderer';
import { camera, resizeCamera, syncCameraToPlayer } from './render/camera';
import { buildEnvironment } from './render/environment';
import { WeaponViewmodel } from './render/weaponViewmodel';
import { EnemyViewManager } from './render/enemyView';
import { vfxPool } from './render/vfx';

import { CONFIG } from './game/config';
import { startLoop } from './game/loop';
import { keyboard } from './game/input';
import { getColliderCount } from './game/collision';
import { Player, MoveKeys } from './game/player';
import { Weapon } from './game/weapon';
import { WaveManager } from './game/waves';
import { AudioManager } from './game/audio';
import { BlackoutController } from './game/blackout';

import { GameHud, GameScreenMode, HudSnapshot } from './ui/hud';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = '<div id="game-root"></div>';
const gameRoot = document.getElementById('game-root')!;
gameRoot.appendChild(renderer.domElement);

const collidables: THREE.Object3D[] = [];
const envLighting = buildEnvironment(scene, renderer, collidables);
vfxPool.addToScene(scene);

const player = new Player();
const viewmodel = new WeaponViewmodel(camera, scene);
const enemyView = new EnemyViewManager(scene);
const audio = new AudioManager();
const blackout = new BlackoutController();

let mode: GameScreenMode = 'title';
let pointerWasLocked = false;
let trauma = 0;
let shakeTime = 0;
let smoothedFps = 60;

const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);
const tmpNormalMat = new THREE.Matrix3();
const tmpForward = new THREE.Vector3();
const tmpMissEnd = new THREE.Vector3();

function addTrauma(amount: number): void {
  trauma = Math.min(1, trauma + amount);
}

function pseudoNoise(t: number, seed: number): number {
  const x = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function getEnemyIdFromHit(obj: THREE.Object3D): number | undefined {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (typeof curr.userData.enemyId === 'number') {
      return curr.userData.enemyId;
    }
    curr = curr.parent;
  }
  return undefined;
}

function computeWorldNormal(hit: THREE.Intersection): THREE.Vector3 {
  const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
  tmpNormalMat.getNormalMatrix(hit.object.matrixWorld);
  return n.applyMatrix3(tmpNormalMat).normalize();
}

function applyWeaponTier(tierIndex: number): void {
  weapon.setTier(tierIndex);
  void viewmodel.setTier(tierIndex);
}

const waves = new WaveManager({
  onWaveStart: (wave) => {
    if (mode === 'playing') {
      hud.showWaveBanner(wave);
      // Trigger gun upgrade every 5 waves (at waves 6, 11, 16, 21, etc.)
      if (wave > 1 && wave % CONFIG.upgrade.upgradeInterval === 1) {
        applyWeaponTier(weapon.tierIndex + 1);
      }
    }
  },
});

const weapon = new Weapon(CONFIG.weapon, {
  onFire: () => {
    audio.playShot(weapon.tierIndex);
    viewmodel.kick(weapon.recoil);
    addTrauma(weapon.trauma);

    const muzzlePos = viewmodel.getMuzzleWorldPosition() ?? camera.position.clone();
    vfxPool.triggerMuzzle(muzzlePos);

    const tierCfg = weapon.tierConfig;
    const tracerStyle = {
      color: tierCfg.tracerColor,
      width: tierCfg.tracerWidth,
      duration: tierCfg.tracerDuration,
    };

    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(centerNdc, camera);
    raycaster.far = CONFIG.weapon.range;

    const enemyHits = raycaster.intersectObjects(enemyView.getRaycastTargets(), true);
    const worldHits = raycaster.intersectObjects(collidables, false);

    const nearestEnemy = enemyHits.length > 0 ? enemyHits[0] : null;
    const nearestWorld = worldHits.length > 0 ? worldHits[0] : null;

    const hitEnemyFirst =
      nearestEnemy !== null &&
      (nearestWorld === null || nearestEnemy.distance <= nearestWorld.distance);

    if (hitEnemyFirst && nearestEnemy) {
      const normal = computeWorldNormal(nearestEnemy);
      vfxPool.triggerTracer(muzzlePos, nearestEnemy.point, tracerStyle);
      vfxPool.triggerImpact(nearestEnemy.point, normal, true);

      const enemyId = getEnemyIdFromHit(nearestEnemy.object);
      if (enemyId !== undefined) {
        const res = waves.registerHit(enemyId, weapon.damage);
        if (res.hit) {
          hud.triggerHitMarker();
        }
      }
    } else if (nearestWorld) {
      const normal = computeWorldNormal(nearestWorld);
      vfxPool.triggerTracer(muzzlePos, nearestWorld.point, tracerStyle);
      vfxPool.triggerImpact(nearestWorld.point, normal, false);
      vfxPool.triggerDecal(nearestWorld.point, normal);
    } else {
      camera.getWorldDirection(tmpForward);
      tmpMissEnd.copy(camera.position).addScaledVector(tmpForward, CONFIG.weapon.range);
      vfxPool.triggerTracer(muzzlePos, tmpMissEnd, tracerStyle);
    }
  },
  onReload: () => {
    audio.playReload();
    viewmodel.startReload(weapon.reloadTime);
  },
});

function buildSnapshot(): HudSnapshot {
  return {
    mode,
    health: player.health,
    maxHealth: CONFIG.player.maxHealth,
    damageFlash: player.damageFlash,
    weaponName: weapon.tierConfig.name,
    ammo: weapon.ammoCount,
    magSize: weapon.magSize,
    isReloading: weapon.isReloading,
    reloadProgress: weapon.reloadProgress,
    wave: waves.waveNumber,
    phase: waves.phase,
    intermissionRemaining: waves.intermissionRemaining,
    remainingEnemies: waves.remainingInWave,
    kills: waves.kills,
    score: waves.score,
  };
}

function requestLockSafe(): void {
  try {
    const maybePromise = renderer.domElement.requestPointerLock?.() as unknown;
    if (maybePromise && typeof (maybePromise as Promise<void>).catch === 'function') {
      (maybePromise as Promise<void>).catch(() => {
        // Headless or browser-blocked pointer lock still allows fallback play
      });
    }
  } catch {
    // Ignore synchronous pointer lock rejections
  }
}

function setGameMode(next: GameScreenMode): void {
  mode = next;
  audio.setMode(next);
  hud.setMode(next, buildSnapshot());
}

function restartGame(): void {
  player.reset();
  weapon.reset();
  viewmodel.reset();
  vfxPool.clearAll();
  enemyView.clear();
  waves.reset(player.position);
  blackout.reset();
  envLighting.setLightLevel(1);
  enemyView.setAmbientLightLevel(1);
  audio.resetMusic();
  trauma = 0;
  syncCameraToPlayer(player);
  setGameMode('playing');
  hud.showWaveBanner(waves.waveNumber);
  requestLockSafe();
}

const hud = new GameHud(gameRoot, {
  onStartOrResume: () => {
    audio.unlock();
    const wasTitle = mode === 'title';
    setGameMode('playing');
    if (wasTitle) {
      hud.showWaveBanner(waves.waveNumber);
    }
    requestLockSafe();
  },
  onRestart: () => {
    audio.unlock();
    restartGame();
  },
});

player.onDamage(() => {
  addTrauma(0.45);
});

player.onDeath(() => {
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock?.();
  }
  setGameMode('gameover');
});

// Initial arena setup: spawn wave 1 immediately so the start screen shows the live scene + robots
waves.reset(player.position);
syncCameraToPlayer(player);
enemyView.sync(waves.enemies);
setGameMode('title');

// Input handlers
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked) {
    pointerWasLocked = true;
    if (mode === 'title' || mode === 'paused') {
      setGameMode('playing');
    }
  } else {
    keyboard.resetAll();
    if (pointerWasLocked && mode === 'playing' && !player.isDead) {
      setGameMode('paused');
    }
    pointerWasLocked = false;
  }
});

document.addEventListener('mousemove', (e) => {
  if (mode !== 'playing') return;
  if (document.pointerLockElement === renderer.domElement) {
    player.applyLookDelta(e.movementX, e.movementY);
  }
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (mode !== 'playing') return;

  audio.unlock();
  if (document.pointerLockElement !== renderer.domElement) {
    requestLockSafe();
  }
  if (!viewmodel.isLoaded) return;
  weapon.fire();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    audio.toggleMute();
    return;
  }
  if (mode !== 'playing') return;
  if (e.code === 'KeyR') {
    weapon.reload();
  }
});

window.addEventListener('resize', resizeCamera);

const keys: MoveKeys = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  sprint: false,
  jump: false,
};

startLoop((delta) => {
  if (delta > 0) {
    const instFps = 1 / delta;
    smoothedFps = smoothedFps * 0.92 + instFps * 0.08;
  }

  const playing = mode === 'playing';

  keys.forward = keyboard.isDown('KeyW');
  keys.backward = keyboard.isDown('KeyS');
  keys.left = keyboard.isDown('KeyA');
  keys.right = keyboard.isDown('KeyD');
  keys.sprint = keyboard.isDown('ShiftLeft') || keyboard.isDown('ShiftRight');
  keys.jump = playing ? keyboard.consumeJump() : false;

  player.update(delta, keys, playing);

  if (playing) {
    weapon.update(delta);
    waves.update(delta, player);
    const lightLevel = blackout.update(delta, true);
    envLighting.setLightLevel(lightLevel);
    enemyView.setAmbientLightLevel(lightLevel);
    viewmodel.update(delta, player.isMoving, player.isSprinting);
    vfxPool.update(delta, camera);
  } else {
    // Keep camera/viewmodel lightly breathing on title/pause without advancing combat
    viewmodel.update(delta * 0.35, false, false);
  }

  enemyView.sync(waves.enemies);

  // Trauma shake decay
  shakeTime += delta;
  trauma = Math.max(0, trauma - 1.6 * delta);
  let shakeX = 0;
  let shakeY = 0;
  let shakeRoll = 0;
  if (trauma > 0) {
    const sq = trauma * trauma;
    const freq = shakeTime * 34;
    shakeX = 0.06 * sq * pseudoNoise(freq, 1);
    shakeY = 0.06 * sq * pseudoNoise(freq, 2);
    shakeRoll = 0.03 * sq * pseudoNoise(freq, 3);
  }

  syncCameraToPlayer(player, shakeX, shakeY, shakeRoll);
  hud.update(delta, buildSnapshot());
  renderer.render(scene, camera);
});

// Diagnostics interface for automated QA & verification
declare global {
  interface Window {
    __THREE_GAME_DIAGNOSTICS__?: {
      renderer: typeof renderer.info;
      readonly state: Record<string, unknown>;
      dev?: {
        startPlaying: () => void;
        setLook: (yaw: number, pitch: number) => void;
        setPlayerPos: (x: number, y: number, z: number) => void;
        fireShot: () => boolean;
        reload: () => boolean;
        setWeaponTier: (tierIndex: number) => void;
        triggerBlackout: () => void;
        damagePlayer: (amount: number) => void;
        restart: () => void;
      };
    };
  }
}

window.__THREE_GAME_DIAGNOSTICS__ = {
  renderer: renderer.info,
  get state() {
    return {
      mode,
      fps: Math.round(smoothedFps),
      colliders: getColliderCount(),
      player: {
        x: Number(player.position.x.toFixed(3)),
        y: Number(player.position.y.toFixed(3)),
        z: Number(player.position.z.toFixed(3)),
        yaw: Number(player.yaw.toFixed(3)),
        pitch: Number(player.pitch.toFixed(3)),
        health: player.health,
        onGround: player.onGround,
      },
      weapon: {
        tier: weapon.tierIndex,
        name: weapon.tierConfig.name,
        modelName: weapon.tierConfig.modelName,
        ammo: weapon.ammoCount,
        magSize: weapon.magSize,
        damage: weapon.damage,
        reloadTime: weapon.reloadTime,
        recoil: weapon.recoil,
        fireRate: weapon.fireRate,
        tracerColor: weapon.tierConfig.tracerColor,
        state: weapon.stateReadonly,
        isReloading: weapon.isReloading,
      },
      wave: {
        number: waves.waveNumber,
        phase: waves.phase,
        remaining: waves.remainingInWave,
        kills: waves.kills,
        score: waves.score,
      },
      enemies: waves.enemies.map((e) => ({
        id: e.id,
        tier: e.tier,
        state: e.state,
        health: e.health,
        x: Number(e.position.x.toFixed(2)),
        y: Number(e.position.y.toFixed(2)),
        z: Number(e.position.z.toFixed(2)),
      })),
      vfx: {
        activeDecals: vfxPool.activeDecalCount,
      },
      blackout: {
        phase: blackout.phase,
        lightLevel: Number(blackout.lightLevel.toFixed(3)),
        nextInSeconds: Number(blackout.nextInSeconds.toFixed(2)),
      },
      assets: {
        pistolLoaded: viewmodel.isLoaded,
        pistolError: viewmodel.loadErrorMessage,
        robotLoaded: enemyView.isLoaded,
        robotError: enemyView.loadErrorMessage,
      },
    };
  },
  ...(import.meta.env.DEV
    ? {
        dev: {
          startPlaying: () => setGameMode('playing'),
          setLook: (yaw: number, pitch: number) => {
            player.yaw = yaw;
            player.pitch = pitch;
            syncCameraToPlayer(player);
          },
          setPlayerPos: (x: number, y: number, z: number) => {
            player.position.x = x;
            player.position.y = y;
            player.position.z = z;
            syncCameraToPlayer(player);
          },
          fireShot: () => weapon.fire(),
          reload: () => weapon.reload(),
          setWeaponTier: (tierIndex: number) => applyWeaponTier(tierIndex),
          triggerBlackout: () => blackout.triggerNow(),
          damagePlayer: (amount: number) => player.takeDamage(amount),
          restart: () => restartGame(),
        },
      }
    : {}),
};
