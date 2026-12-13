import * as THREE from 'three';

/**
 * Shared geometry / material registry. Guarantees each geometry and material
 * is instantiated once and reused — never created inside the render loop.
 */
export class Registry {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.Material>();

  getGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
    let geo = this.geometries.get(key);
    if (!geo) {
      geo = factory();
      this.geometries.set(key, geo);
    }
    return geo as T;
  }

  getMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
    let mat = this.materials.get(key);
    if (!mat) {
      mat = factory();
      this.materials.set(key, mat);
    }
    return mat as T;
  }

  dispose(): void {
    for (const geo of this.geometries.values()) geo.dispose();
    for (const mat of this.materials.values()) mat.dispose();
    this.geometries.clear();
    this.materials.clear();
  }
}

export const registry = new Registry();
