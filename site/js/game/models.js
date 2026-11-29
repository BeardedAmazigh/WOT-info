/**
 * Scenery models from Sketchfab (CC BY 4.0, credited in site/models/manifest.json and the site footer),
 * prepared by tools/build_models.mjs. Collisions are laid out from the manifest straight away;
 * the meshes stream in afterwards and fall back to simple boxes if a download fails.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import MANIFEST from '../../models/manifest.js';

export const MODELS = MANIFEST.models;
const BASE = new URL('../../models/', import.meta.url).href;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

/** Resolves to the model's scene graph (shared; clone it per placement), or null on failure. */
export function loadModel(name) {
  if (!cache.has(name)) {
    cache.set(name, new Promise((res) => {
      loader.load(`${BASE}${name}.glb`, (g) => {
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m.map) m.map.anisotropy = 4; m.envMapIntensity = 0.6; }
        });
        res(g.scene);
      }, undefined, () => res(null));
    }));
  }
  return cache.get(name);
}

/** Model names available on a map, by kind. */
export function modelsFor(mapKey, kind) {
  return Object.entries(MODELS).filter(([, m]) => m.maps.includes(mapKey) && m.kind === kind).map(([k]) => k);
}

export const CREDITS = Object.values(MODELS).map((m) => m.credit).filter((c) => c?.title);
