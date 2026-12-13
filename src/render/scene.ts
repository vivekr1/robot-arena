import * as THREE from 'three';
import { CONFIG } from '../game/config';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.render.backgroundColor);
scene.fog = new THREE.Fog(CONFIG.render.fogColor, CONFIG.render.fogNear, CONFIG.render.fogFar);

export default scene;
