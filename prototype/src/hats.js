import * as THREE from "three";
import { addInk, toon } from "./style.js";

const material = toon;

function part(group, geometry, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  return addInk(mesh);
}

// 高さは、頭のてっぺん（モデル座標で約1.0）に合わせてある
const BUILDERS = {
  ribbon(group) {
    const red = material("#e8364f");
    for (const side of [-1, 1]) {
      const loop = part(group, new THREE.SphereGeometry(0.1, 20, 14), red, side * 0.1, 1.01, 0.12);
      loop.scale.set(1.05, 0.75, 0.45);
      loop.rotation.z = side * 0.35;
    }
    part(group, new THREE.SphereGeometry(0.045, 16, 12), red, 0, 1, 0.14);
  },
  straw(group) {
    const straw = material("#ecc873");
    part(group, new THREE.CylinderGeometry(0.4, 0.43, 0.025, 40), straw, 0, 0.965);
    const top = part(group, new THREE.SphereGeometry(0.23, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), straw, 0, 0.97);
    top.scale.y = 0.75;
    part(group, new THREE.CylinderGeometry(0.232, 0.236, 0.05, 32), material("#d9485f"), 0, 0.995);
  },
  crown(group) {
    const gold = material("#ffc928");
    gold.emissive.set("#8a5a00");
    gold.emissiveIntensity = 0.35;
    gold.side = THREE.DoubleSide;
    part(group, new THREE.CylinderGeometry(0.19, 0.17, 0.09, 32, 1, true), gold, 0, 1.02);
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const x = Math.sin(angle) * 0.185;
      const z = Math.cos(angle) * 0.185;
      part(group, new THREE.ConeGeometry(0.055, 0.12, 12), gold, x, 1.11, z);
      part(group, new THREE.SphereGeometry(0.022, 12, 8), material(i % 2 ? "#4da3ff" : "#ff4d6d"), x * 1.03, 1.02, z * 1.03);
    }
  },
};

/** モデル座標で作った帽子を、頭のボーンに付ける。アニメーションで頭と一緒に動く。 */
export function createHat(id, head, headFromModel) {
  const hat = new THREE.Group();
  BUILDERS[id](hat);
  hat.matrixAutoUpdate = false;
  hat.matrix.copy(headFromModel);
  head.add(hat);
  return hat;
}
