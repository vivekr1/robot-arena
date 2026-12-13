import * as THREE from 'three';
import { Player } from '../game/player';
import { CONFIG } from '../game/config';

export const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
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
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
