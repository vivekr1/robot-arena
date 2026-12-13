import * as THREE from 'three';
import { Player } from '../game/player';
import { CONFIG } from '../game/config';

function getAspect(): number {
  const width = Math.max(1, document.documentElement.clientWidth || window.innerWidth);
  const height = Math.max(1, document.documentElement.clientHeight || window.innerHeight);
  return width / height;
}

export const camera = new THREE.PerspectiveCamera(75, getAspect(), 0.1, 100);
camera.rotation.order = 'YXZ';

export function syncCameraToPlayer(player: Player, shakeX = 0, shakeY = 0, shakeRoll = 0): void {
  camera.position.set(
    player.position.x + shakeX,
    player.position.y + CONFIG.player.eyeHeight + shakeY,
    player.position.z
  );
  camera.rotation.order = 'YXZ';
  camera.rotation.set(player.pitch, player.yaw, shakeRoll);
}

export function resizeCamera(): void {
  camera.aspect = getAspect();
  camera.updateProjectionMatrix();
}
