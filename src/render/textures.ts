import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const textureCache = new Map<string, THREE.Texture>();

/**
 * Load a texture from public/assets/textures/PNG/ with RepeatWrapping.
 * Cached by path + repeat count so textures are never duplicated.
 */
export function loadTexture(
  path: string,
  repeatX = 1,
  repeatY = 1
): THREE.Texture {
  const key = `${path}|${repeatX}|${repeatY}`;
  const existing = textureCache.get(key);
  if (existing) return existing;

  const texture = loader.load(`${import.meta.env.BASE_URL}assets/textures/PNG/${path}`);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  textureCache.set(key, texture);
  return texture;
}
