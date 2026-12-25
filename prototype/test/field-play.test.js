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
const { MAZE, OUTER_SPOTS } = await import("../src/areas/field/wide-plan.ts");
const { fadeOccluders } = await import("../src/camera.js");

const center = { x: 0, z: -125 };
/** 景色がもうできている野原。 */
const built = (detail, sails = undefined) => (use) => use({ detail: Object.assign(detail, { userData: { sails } }) });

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
  const play = create(t, { center, whenBuilt: built(new THREE.Group()) });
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

test("野原の景色がまだ無くても遊びの決まりは働き、動物は景色ができたときに置かれる", () => {
  const t = town(memory());
  let show;
  const play = create(t, { center, whenBuilt: (use) => (show = use) });
  put(t, play.ranch.animals[0]);
  step(play);
  play.target({ ...t.leader.position, indoors: false }).use();
  assert.ok(play.ranch.animals.some(({ mood }) => mood === "happy"));
  const detail = new THREE.Group();
  show({ detail });
  assert.ok(detail.children.length > 0);
  step(play);
});

test("車に乗っている間は、動物にも迷路の「外へ出る」にも使えない", () => {
  const t = town(memory());
  const play = create(t, { center, whenBuilt: built(new THREE.Group()) });
  t.driving = /** @type {any} */ ({});
  put(t, play.ranch.animals[0]);
  assert.equal(play.target({ ...t.leader.position, indoors: false }), null);
  assert.equal(play.action, null);
});

test("迷路の中では、どこからでも「外へ出る」で入口の外へ出られる", () => {
  const t = town(memory());
  const play = create(t, { center, whenBuilt: built(new THREE.Group()) });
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
  const play = create(t, { center, whenBuilt: built(new THREE.Group()) });
  for (const p of [MAZE.entrance.outside, { x: MAZE.entrance.at.x + 0.5, z: MAZE.entrance.at.z },
    { x: MAZE.exit.at.x - 0.5, z: MAZE.exit.at.z }, MAZE.exit.outside]) {
    put(t, p);
    step(play);
  }
  assert.match(t.said.at(-1), /^ゴール！ 0\.2秒（新記録）$/);
  assert.equal(create(town(storage), { center, whenBuilt: built(new THREE.Group()) }).book.best, play.book.best);
});

test("風車の羽は、町の天気に合わせて回る", () => {
  const sail = new THREE.Object3D();
  const play = create(town(memory()), { center, whenBuilt: built(new THREE.Group(), [sail]) });
  for (let i = 0; i < 100; i++) step(play);
  assert.ok(play.windmill.speed > 1);
  assert.equal(sail.rotation.z, play.windmill.angle);
});

test("牧場と迷路の見た目は、動物を含めて描く回数が少ない", () => {
  const parent = new THREE.Group();
  buildFixtures(parent);
  create(town(memory()), { center, whenBuilt: built(parent) });
  let draws = 0;
  parent.traverse((o) => (draws += /** @type {any} */ (o).isMesh ? 1 : 0));
  // 牧場、迷路、岩と腰かけ、木3本の形、出入り口の札、小道、動物の部品。それぞれ輪郭線を含む
  assert.ok(draws <= 23, `${draws}`);
});

/** 入口から迷路へ入り、計測が始まった町。 */
function running() {
  const t = town(memory());
  const play = create(t, { center, whenBuilt: built(new THREE.Group()) });
  for (const p of [MAZE.entrance.outside, { x: MAZE.entrance.at.x + 0.5, z: MAZE.entrance.at.z }]) {
    put(t, p);
    step(play);
  }
  return { t, play };
}

test("時間を計っている間は、「外へ出る」を1回押しても、続けてたたいても、計測は消えない", () => {
  const { t, play } = running();
  const before = t.leader.position.x;
  play.action.use(false);
  play.action.use(true);
  play.action.use(false);
  step(play);
  assert.equal(play.run.running, true);
  assert.equal(t.leader.position.x, before);
  assert.equal(play.action.label, "本当に出る");
});

test("時間を計っている間は、少し置いて押し直すと外へ出られる", () => {
  const { play } = running();
  play.action.use(false);
  for (let i = 0; i < 8; i++) step(play);
  play.action.use(false);
  assert.equal(play.run.running, false);
  assert.equal(play.action, null);
});

test("押し直さずにいると、もう一度、確かめるところから始まる", () => {
  const { play } = running();
  play.action.use(false);
  for (let i = 0; i < 40; i++) step(play);
  assert.equal(play.action.label, "外へ出る");
  play.action.use(false);
  assert.equal(play.run.running, true);
});

const friend = ({ x, z }) => ({ position: new THREE.Vector3(x + center.x, 0, z + center.z), riding: false });
const local = ({ x, z }) => ({ x: x - center.x, z: z - center.z });
const within = ({ x, z }) => x > MAZE.rect.minX && x < MAZE.rect.maxX && z > MAZE.rect.minZ && z < MAZE.rect.maxZ;

test("迷路の中にいる間、付いてくる仲間は入口の外で待つ", () => {
  const { t, play } = running();
  const spots = play.gather([], [0, 1, 2].map(() => ({ x: t.leader.position.x, z: t.leader.position.z }))).map(local);
  assert.equal(spots.length, 3);
  for (const p of spots) {
    assert.ok(!within(p) && Math.hypot(p.x - MAZE.entrance.outside.x, p.z - MAZE.entrance.outside.z) < 3, JSON.stringify(p));
  }
  // 互いに重ならず、「外へ出る」の行き先も空ける
  [...spots, MAZE.entrance.outside].forEach((a, i, all) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.9)));
});

test("迷路の外にいるとき、仲間の行き先は迷路の中にならず、中にいた仲間は外へ出る", () => {
  const t = town(memory());
  const play = create(t, { center, whenBuilt: built(new THREE.Group()) });
  put(t, MAZE.exit.outside);
  const stuck = friend({ x: MAZE.rect.minX + 4, z: MAZE.rect.minZ + 4 });
  const free = friend({ x: 0, z: 0 });
  const [behind] = play.gather([stuck, free], [friend({ x: MAZE.exit.at.x - 0.8, z: MAZE.exit.at.z }).position]).map(local);
  assert.ok(!within(behind) && !within(local(stuck.position)));
  assert.deepEqual(local(free.position), { x: 0, z: 0 });
});

test("牧場、迷路、岩と腰かけはカメラが近くても透けず、外側の木は視線をさえぎる1本だけが透ける", () => {
  const parent = new THREE.Group();
  const fixtures = buildFixtures(parent);
  parent.updateMatrixWorld(true);
  const tree = OUTER_SPOTS.find(({ kind }) => kind === "tree");
  const view = { target: new THREE.Vector3(tree.x, 1, tree.z - 4) };
  const camera = { position: new THREE.Vector3(tree.x, 3, tree.z + 5) };
  for (let i = 0; i < 60; i++) fadeOccluders(fixtures, camera, view, 0.1);
  const faded = fixtures.filter((mesh) => (mesh.userData.opacity ?? 1) < 1);
  assert.deepEqual(faded.map(({ position: { x, z } }) => [x, z]), [[tree.x, tree.z]]);
});
