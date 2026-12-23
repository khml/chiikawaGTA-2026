import assert from "node:assert/strict";
import * as THREE from "three";
import { test } from "node:test";
import { placeCamera } from "../src/camera.js";
import { sightOf } from "../src/sight.ts";

/** main.js と同じ置き方で、yaw の向きから原点を追うカメラ。 */
function cameraBehind(aspect, distance, pitch) {
  const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 220);
  placeCamera(camera, { yaw: Math.PI, pitch, target: null }, { x: 0, y: 1, z: 0 }, distance, 1);
  return camera;
}

test("スマホでいちばん引いた横長の画面でも、前方の近い車と画面の端の車は映る扱いになる", () => {
  for (const aspect of [844 / 390, 21 / 9, 390 / 844]) {
    const sees = sightOf(cameraBehind(aspect, 8.7, 0.35));
    assert.ok(sees({ x: 0, z: 15 }), `${aspect} 前方`);
    assert.ok(sees({ x: 0, z: 20 }), `${aspect} 先`);
  }
  // 横の端は、画面の幅いっぱいの向き
  assert.ok(sightOf(cameraBehind(844 / 390, 8.7, 0.35))({ x: 14, z: 5 }));
});

test("後ろや真横の車と、30mより遠い車は、映らない扱いになる", () => {
  const sees = sightOf(cameraBehind(844 / 390, 8.7, 0.35));
  for (const spot of [{ x: 0, z: -15 }, { x: 25, z: -5 }, { x: -25, z: -5 }, { x: 0, z: 40 }]) {
    assert.ok(!sees(spot), JSON.stringify(spot));
  }
});
