import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { BorrowView } from "../src/borrow-view.js";

/** 町の車と乗れる車の見た目は画面がないと作れないので、仮の形を置く。 */
function setup() {
  const scene = new THREE.Scene();
  const movers = new THREE.Group();
  const object = new THREE.Group();
  movers.add(object);
  scene.add(movers);
  const state = {};
  const trafficView = { state, object, model: { body: { color: new THREE.Color("#8cc6ee") } } };
  const spare = { object: new THREE.Group(), setColor(color) { this.color = color; }, place() {} };
  const view = new BorrowView(scene, [{ cars: [trafficView] }], spare, [], { isOn: () => false });
  return { scene, movers, object, state, spare, view };
}

test("返した町の車は、借りる前と同じ表示の組に戻る", () => {
  const { movers, object, state, spare, view, scene } = setup();
  view.lend(state);
  assert.equal(object.parent, null);
  assert.equal(spare.object.parent, scene);
  view.back(state);
  assert.equal(object.parent, movers);
  assert.equal(spare.object.parent, null);
});

test("借りた車の色は、地図の点にも使える文字列になる", () => {
  const { state, spare, view } = setup();
  view.lend(state);
  assert.equal(spare.color, "#8cc6ee");
});
