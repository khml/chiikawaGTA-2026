// 水に入ったキャラのまわりに広がる、波の輪。
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { WaterMarks } from "../src/props/water.js";

test("波の輪は、広がっている間だけ描く", () => {
  const marks = new WaterMarks(new THREE.Scene(), { emit() {} });
  assert.equal(marks.mesh.visible, false);
  marks.ring({ x: 3, z: 4 }, 1);
  marks.update(0.1, [], 0);
  assert.ok(marks.mesh.visible && marks.mesh.count === 1);
  const at = new THREE.Matrix4();
  marks.mesh.getMatrixAt(0, at);
  assert.deepEqual([at.elements[12], at.elements[14]], [3, 4]);
  marks.update(5, [], 0);
  assert.equal(marks.mesh.visible, false);
});
