import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { setLamps } from "../../props/night.js";
import { forest } from "./area.ts";
import { deepNetwork, SIGN_SHAPES, signsOf, VALLEY } from "./deep-plan.ts";
import { buildDeep } from "./deep-view.js";
import { buildPads } from "./pads-view.js";
import { WIDEST_METERS } from "../../coarse.js";
import { buildSigns, signShape } from "./sign-view.js";
import { PADS } from "./valley.ts";

function built() {
  const scene = new THREE.Scene();
  buildDeep(scene);
  buildSigns(signsOf(deepNetwork(forest)), scene);
  buildPads(scene, PADS);
  const meshes = [];
  scene.traverse((o) => o instanceof THREE.Mesh && meshes.push(o));
  return { scene, meshes };
}

test("足す物の見た目は、道しるべを除いて、35回以下の描画で収まる", () => {
  const signs = new THREE.Scene();
  buildSigns(signsOf(deepNetwork(forest)), signs);
  let inSigns = 0;
  signs.traverse((o) => { inSigns += Number(o instanceof THREE.Mesh); });
  const { meshes } = built();
  assert.ok(meshes.length - inSigns <= 35, `${meshes.length - inSigns}`);
});

test("道しるべは、遠くで粗い形にしてまとめ直せる大きさに分かれている", () => {
  const scene = new THREE.Scene();
  buildSigns(signsOf(deepNetwork(forest)), scene);
  assert.ok(scene.children.length > 1);
  for (const { geometry } of /** @type {THREE.Mesh[]} */ (scene.children)) {
    geometry.computeBoundingSphere();
    assert.ok(/** @type {THREE.Sphere} */ (geometry.boundingSphere).radius < WIDEST_METERS);
  }
});

test("光源を増やさず、夜だけ光る素材で見せる", () => {
  const { scene, meshes } = built();
  scene.traverse((o) => assert.ok(!(o instanceof THREE.Light)));
  const glowing = meshes.filter(({ material }) => material.userData.glow);
  assert.ok(glowing.length >= 4);
  setLamps(0);
  assert.ok(glowing.every(({ material }) => !material.visible));
  setLamps(1);
  assert.ok(glowing.every(({ material }) => material.visible));
  setLamps(0);
});

test("谷のきのこは、灯りの消える昼も、かさが見える", () => {
  const { scene, meshes } = built();
  scene.updateMatrixWorld(true);
  setLamps(0);
  const ray = new THREE.Raycaster();
  const shown = meshes.filter(({ material }) => material.visible && material.side !== THREE.BackSide);
  const colors = new Set();
  for (let x = -9; x <= 9; x += 0.1) {
    for (let z = -9; z <= 9; z += 0.1) {
      ray.set(new THREE.Vector3(VALLEY.x + x, 3, VALLEY.z + z), new THREE.Vector3(0, -1, 0));
      const [hit] = ray.intersectObjects(shown, false);
      if (!hit || hit.point.y < 0.5) continue;
      const { color } = /** @type {THREE.Mesh} */ (hit.object).geometry.attributes;
      if (color) colors.add([color.getX(hit.face.a), color.getY(hit.face.a), color.getZ(hit.face.a)].map((v) => v.toFixed(2)).join());
    }
  }
  assert.ok(colors.size >= 3, [...colors].join(" "));
});

test("道しるべの上の形は、どの2つも違う", () => {
  const shapes = Object.values(SIGN_SHAPES).map((name) => {
    const geometry = signShape(name);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    return [geometry.attributes.position.count, ...[...min.toArray(), ...max.toArray()].map((v) => v.toFixed(2))].join();
  });
  assert.equal(new Set(shapes).size, shapes.length);
});

test("木の上の家の葉は、上にいるカメラより高い所にある", () => {
  const scene = new THREE.Scene();
  const [, canopy] = buildDeep(scene);
  canopy.geometry.computeBoundingBox();
  assert.ok(canopy.geometry.boundingBox.min.y > 6 + 3);
});
