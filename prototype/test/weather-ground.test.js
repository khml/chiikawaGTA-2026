// 高さのある町で、雨、雪、跡、水たまり、散らし飾りが地面に合うことを確かめる。
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import * as THREE from "three";
import { createFalling, createFootprints, createPuddles, createScatter, createTracks } from "../src/props/weather.js";
import { groundAt, useGround } from "../src/terrain.ts";

const HEIGHT = 8;
/** 高さ8mの台地へ、東へ向かって上る坂。 */
const hill = (x) => Math.min(HEIGHT, Math.max(0, x * 0.4));
const road = Array.from({ length: 11 }, (_, i) => ({ x: 4 + i, z: 0 }));
const CENTER = { x: 0, z: -200 };

const placed = (mesh) => Array.from({ length: mesh.count }, (_, i) => {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(i, matrix);
  return matrix;
});
/** 置いた形のいちばん低い所と、その真下の地面との差。origin は形の座標の原点。 */
const gapOf = (mesh, matrix, origin = { x: 0, z: 0 }) => {
  const { position } = mesh.geometry.attributes;
  const gaps = Array.from({ length: position.count }, (_, i) => {
    const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix);
    return p.y - groundAt(p.x + origin.x, p.z + origin.z);
  });
  return [Math.min(...gaps), Math.max(...gaps)];
};
const assertOnGround = (mesh, origin) => {
  assert.ok(mesh.count > 0);
  for (const matrix of placed(mesh)) {
    const [low, high] = gapOf(mesh, matrix, origin);
    assert.ok(low > 0 && high < 0.2, `地面から ${low.toFixed(3)}〜${high.toFixed(3)}m`);
  }
};

beforeEach(() => useGround(hill));
afterEach(() => useGround(null));

test("山の上でも、雨と雪は足元の地面から頭の上まで降る", () => {
  const falling = createFalling(new THREE.Scene(), { width: 0.05, height: 0.05, color: "#fff", fall: { width: 18, height: 8, speed: 1, sway: 0 } }, 400);
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(40, HEIGHT + 2.5, 0);
  falling.update(12.3, camera, 400);
  const heights = placed(falling.mesh).map(({ elements }) => elements[13] - HEIGHT);
  assert.ok(Math.min(...heights) >= 0 && Math.min(...heights) < 0.5);
  assert.ok(Math.max(...heights) > 7);
});

test("坂を歩いた足跡と、車の跡は、埋まらずに坂の面に付く", () => {
  const [prints, tracks] = [createFootprints(new THREE.Scene()), createTracks(new THREE.Scene())];
  const car = {};
  for (let x = 4; x < 16; x += 0.6) {
    prints.walk(0, { x, z: 0 });
    tracks.roll(car, { x, z: 0 });
  }
  assertOnGround(prints.mesh);
  assertOnGround(tracks.mesh);
});

test("坂にある水たまりと、木の根元の散らし飾りは、埋まらずに坂の面に付く", () => {
  const area = { roads: [{ points: road }], plants: [{ kind: "tree", x: 10, z: 5, r: 0.5 }], roadGap: () => 9 };
  const group = new THREE.Group();
  createPuddles(area, group, CENTER)(1);
  createScatter(area, group, CENTER);
  assert.equal(group.children.length, 3);
  for (const mesh of group.children) assertOnGround(mesh, CENTER);
});

test("平らな町では、水たまりは地面に水平に置かれる", () => {
  useGround(null);
  const group = new THREE.Group();
  createPuddles({ roads: [{ points: road }], plants: [] }, group, CENTER)(1);
  for (const matrix of placed(group.children[0])) assert.ok(gapOf(group.children[0], matrix).every((gap) => Math.abs(gap - 0.027) < 1e-6));
});

test("足跡と車の跡は、付いている間だけ描く", () => {
  for (const [marks, step] of [[createFootprints(new THREE.Scene()), "walk"], [createTracks(new THREE.Scene()), "roll"]]) {
    assert.equal(marks.mesh.visible, false);
    marks[step]("a", { x: 0, z: 0 });
    marks[step]("a", { x: 1, z: 0 });
    assert.ok(marks.mesh.visible && marks.mesh.count > 0);
    marks.clear();
    assert.equal(marks.mesh.visible, false);
  }
});
