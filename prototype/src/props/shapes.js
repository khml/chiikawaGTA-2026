// 物の形を組み立てる部品と、よく使う色。
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const WOOD = "#c58f5e";
export const DARK_WOOD = "#a06f47";
export const CREAM = "#fffaf0";

export const ball = new THREE.SphereGeometry(1, 12, 8);
// 花びら用。数が多く、小さくしか映らないので粗くする
export const bead = new THREE.SphereGeometry(1, 5, 3);
export const box = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, r);
export const rod = (r1, r2, h, n = 14) => new THREE.CylinderGeometry(r1, r2, h, n);
export const lathe = (profile, n = 32) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);
