// 画面を使わずに、町の操作から牧場と迷路と風車が使えることを確かめる。
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";

class Element {
  style = {};
  append() {}
  setAttribute() {}
  getContext = () => new Proxy({}, { get: () => () => ({ width: 10 }), set: () => true });
}
globalThis.document = /** @type {any} */ ({ createElement: () => new Element(), head: new Element(), body: new Element() });

const { create } = await import("../src/features/field-play.js");
const { buildFixtures } = await import("../src/areas/field/attractions-view.js");
const { MAZE } = await import("../src/areas/field/wide-plan.ts");

const center = { x: 0, z: -125 };

function town(storage) {
  const said = [];
  const leader = { position: new THREE.Vector3(), object: new THREE.Object3D(), speed: 0, flying: false };
  return {
    said, leader, storage, driving: null, indoors: { active: false }, characters: [leader], movers: () => [],
    say: (text) => said.push(text), listener: { emit() {} }, features: { get: () => ({ weather: "rain" }) },
  };
}
const memory = () => {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
};
const put = (t, { x, z }) => t.leader.position.set(x + center.x, 0, z + center.z);
const step = (play) => play.step(0.1, { indoors: false, paused: false });

test("動物のそばでは、行動ボタンでなで、ジャンプのボタンで草をあげられる", () => {
  const t = town(memory());
  const play = create(t, { center, parent: new THREE.Group() });
  const [a, b] = play.ranch.animals;
  put(t, { x: a.x + 1, z: a.z });
  const target = play.target({ ...t.leader.position, indoors: false });
  assert.equal(target.label, "なでる");
  target.use();
  assert.equal(a.mood, "happy");
  put(t, { x: b.x + 1, z: b.z });
  assert.equal(play.action.label, "草をあげる");
  play.action.use(false);
  assert.ok(play.ranch.animals.some(({ mood }) => mood === "eating"));
  assert.equal(t.said.length, 2);
});

test("車に乗っている間は、動物にも迷路の「外へ出る」にも使えない", () => {
  const t = town(memory());
  const play = create(t, { center, parent: new THREE.Group() });
  t.driving = /** @type {any} */ ({});
  put(t, play.ranch.animals[0]);
  assert.equal(play.target({ ...t.leader.position, indoors: false }), null);
  assert.equal(play.action, null);
});

test("迷路の中では、どこからでも「外へ出る」で入口の外へ出られる", () => {
  const t = town(memory());
  const play = create(t, { center, parent: new THREE.Group() });
  put(t, { x: MAZE.exit.at.x - 3, z: MAZE.exit.at.z - 2 });
  assert.equal(play.action.label, "外へ出る");
  play.action.use(false);
  const { x, z } = t.leader.position;
  assert.ok(Math.hypot(x - center.x - MAZE.entrance.outside.x, z - center.z - MAZE.entrance.outside.z) < 1e-6);
  assert.equal(play.action, null);
});

test("迷路を抜けると時間を知らせて、いちばんの記録を残す", () => {
  const storage = memory();
  const t = town(storage);
  const play = create(t, { center, parent: new THREE.Group() });
  for (const p of [MAZE.entrance.outside, { x: MAZE.entrance.at.x + 0.5, z: MAZE.entrance.at.z },
    { x: MAZE.exit.at.x - 0.5, z: MAZE.exit.at.z }, MAZE.exit.outside]) {
    put(t, p);
    step(play);
  }
  assert.match(t.said.at(-1), /^ゴール！ 0\.2秒（新記録）$/);
  assert.equal(create(town(storage), { center, parent: new THREE.Group() }).book.best, play.book.best);
});

test("風車の羽は、町の天気に合わせて回る", () => {
  const sail = new THREE.Object3D();
  const play = create(town(memory()), { center, parent: new THREE.Group(), sails: () => [sail] });
  for (let i = 0; i < 100; i++) step(play);
  assert.ok(play.windmill.speed > 1);
  assert.equal(sail.rotation.z, play.windmill.angle);
});

test("牧場と迷路の見た目は、動物を含めて描く回数が少ない", () => {
  const parent = new THREE.Group();
  buildFixtures(parent);
  create(town(memory()), { center, parent });
  let draws = 0;
  parent.traverse((o) => (draws += /** @type {any} */ (o).isMesh ? 1 : 0));
  // 牧場と迷路の形、出入り口の札、小道、動物の部品。それぞれ輪郭線を含む
  assert.ok(draws <= 15, `${draws}`);
});
