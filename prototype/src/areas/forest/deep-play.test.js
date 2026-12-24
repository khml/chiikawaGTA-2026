// 町を受け取る遊びを、画面の代わりの最小の町で動かす。
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { scopeOf, WALK_INNER, WALK_OUTER } from "../../lookout-deck.ts";
import { Listener } from "../../sounds.ts";
import { DEEP_HALF, SPRING, VALLEY } from "./deep-plan.ts";
import { inShallows, SEATS } from "./spring.ts";
import { ladderFoot, TREE_DECK_HEIGHT } from "./treehouse.ts";
import { BOUNCE_SECONDS, GlowPads, PAD_REARM } from "./valley.ts";

const node = () => ({ style: {}, hidden: false, append() {}, after() {}, setAttribute() {} });
globalThis.document = /** @type {any} */ ({ createElement: node, querySelector: node });
globalThis.addEventListener = () => {};
const treehouse = await import("../../features/treehouse.js");
const touch = await import("../../features/forest-touch.js");
// 置く所がある時の欄だけを調べる
const treehouseAt = (t, place) => /** @type {any} */ (treehouse.create(t, place));
const touchAt = (t, place) => /** @type {any} */ (touch.create(t, place));

const bone = () => {
  const object = new THREE.Group();
  for (const name of ["Body", "Head", "ArmL", "ArmR", "LegL", "LegR"]) {
    const part = new THREE.Object3D();
    part.name = name;
    object.add(part);
  }
  return object;
};

function town({ playing = false, together = true } = {}) {
  const characters = [0, 1, 2, 3].map(() => ({ position: new THREE.Vector3(), object: bone(), speed: 0, ground: 0 }));
  const said = [];
  return {
    characters, leader: characters[0], together, said,
    world: { areas: [{ id: "forest", half: DEEP_HALF, center: { x: -100, z: 0 } }] },
    view: { distance: 12, pitch: 0.6, yaw: 0, target: null },
    camera: { fov: 40, updateProjectionMatrix() {} },
    scene: Object.assign(new THREE.Scene(), { fog: { near: 20, far: 60 } }),
    around: { showAll() {}, visit() {} },
    crew: { strolls: [] },
    listener: new Listener(),
    features: { get: () => ({ playing }) },
    say: (text) => said.push(text),
  };
}

const at = (t) => ({ x: t.leader.position.x, z: t.leader.position.z, indoors: false });
const place = { x: 10, z: 20, face: 1 };
const NOW = { indoors: false, paused: false };

function climbed(options) {
  const t = town(options);
  const house = treehouseAt(t, place);
  const foot = ladderFoot(place, place.face);
  t.leader.position.set(foot.x, 0, foot.z);
  house.target(at(t)).use();
  return { t, house };
}

test("森が60m四方の町と、森のない町には、何も置かない", () => {
  for (const areas of [[], [{ id: "forest", half: 30, center: { x: 0, z: 0 } }]]) {
    const t = { ...town(), world: { areas } };
    assert.deepEqual(treehouse.create(t), { id: "treehouse" });
    assert.deepEqual(touch.create(t), { id: "forest-touch" });
    assert.equal(t.scene.children.length, 0);
  }
});

test("はしごの足で昇ると、仲間も一緒に床へ上がり、開き直しに残す場所ははしごの足になる", () => {
  const { t, house } = climbed();
  assert.ok(house.aloft);
  for (const c of t.characters) assert.equal(c.position.y, TREE_DECK_HEIGHT);
  assert.deepEqual(house.ground, ladderFoot(place, place.face));
});

test("ほかの遊びの途中は、昇らない", () => {
  const { house } = climbed({ playing: true });
  assert.equal(house.aloft, false);
});

test("上では、どれだけ外や内へ歩いても、床から落ちない", () => {
  const { t, house } = climbed();
  for (const r of [0, 1, 3.6, 6]) {
    for (let a = 0; a < 6; a++) {
      t.leader.position.set(place.x + Math.sin(a) * r, 0, place.z + Math.cos(a) * r);
      house.finish(0.1, NOW);
      const out = Math.hypot(t.leader.position.x - place.x, t.leader.position.z - place.z);
      assert.ok(out >= WALK_INNER - 1e-9 && out <= WALK_OUTER + 1e-9, `${out}`);
      assert.equal(t.leader.position.y, TREE_DECK_HEIGHT);
    }
  }
});

test("上の行動ボタンで座ると、仲間も座って歩けなくなり、立つと戻る", () => {
  const { t, house } = climbed();
  house.action.use(false);
  house.finish(0.1, NOW);
  assert.ok(house.sitting);
  assert.equal(house.busy.label, "立つ");
  assert.equal(house.action, null);
  const body = t.characters[2].object.getObjectByName("Body");
  assert.ok(body.position.y < 0);
  house.busy.use();
  assert.equal(house.sitting, false);
  assert.equal(body.position.y, 0);
});

test("望遠鏡の前ではのぞけ、やめると元の見え方に戻る", () => {
  const { t, house } = climbed();
  const scope = scopeOf(place, place.face);
  t.leader.position.set(scope.x, TREE_DECK_HEIGHT, scope.z);
  const before = { ...t.view };
  house.target(at(t)).use();
  assert.equal(house.busy.label, "望遠鏡をやめる");
  house.busy.use();
  assert.deepEqual(t.view, { ...before, target: null });
});

test("降りると、4人とも地面の重ならない所に立ち、町の見え方に戻る", () => {
  const { t, house } = climbed();
  house.action.use(false);
  house.busy.use();
  const down = house.target(at(t));
  assert.equal(down.label, "はしごを降りる");
  down.use();
  assert.equal(house.aloft, false);
  assert.equal(house.ground, null);
  assert.deepEqual([t.view.distance, t.view.pitch], [12, 0.6]);
  t.characters.forEach((c, i) => {
    assert.equal(c.position.y, 0);
    for (const other of t.characters.slice(i + 1)) assert.ok(c.position.distanceTo(other.position) > 0.6);
  });
});

test("弾むきのこは、歩いて踏むと1回だけ反応し、離れてからまた踏むと反応する", () => {
  const pads = new GlowPads([{ x: 0, z: 0 }]);
  const walk = (x, speed = 1) => pads.update(0.1, { x, z: 0, speed });
  assert.equal(walk(0.3), 0);
  assert.ok(pads.glow(0) > 0.8);
  assert.equal(walk(0.2), null);
  assert.equal(walk(PAD_REARM + 0.1), null);
  assert.equal(walk(0.3), 0);
  pads.update(BOUNCE_SECONDS, { x: 9, z: 0, speed: 0 });
  assert.equal(pads.glow(0), 0);
  assert.equal(pads.squash(0), 1);
});

test("立ち止まっていても、車や空の上からでも、きのこは反応しない", () => {
  const pads = new GlowPads([{ x: 0, z: 0 }]);
  for (const walker of [{ speed: 0 }, { speed: 2, driving: true }, { speed: 2, flying: true }]) {
    assert.equal(pads.update(0.1, { x: 0, z: 0, ...walker }), null);
  }
});

test("きのこを踏むと音がして、泉の浅瀬を歩くと水の音がする", () => {
  const t = town();
  const feature = touchAt(t, { x: 0, z: 0 });
  const [pad] = feature.pads.pads;
  t.leader.speed = 1;
  t.leader.position.set(pad.x, 0, pad.z);
  feature.step(0.1, NOW);
  t.leader.position.set(SPRING.x + 3, 0, SPRING.z);
  assert.ok(inShallows(SPRING, t.leader.position));
  feature.step(0.1, NOW);
  assert.deepEqual(t.listener.waiting.map(({ name }) => name), ["pop", "splash"]);
  assert.ok(Math.hypot(pad.x - VALLEY.x, pad.z - VALLEY.z) < VALLEY.r);
});

test("水辺の切り株には仲間と一緒に座れて、立つまで歩かない", () => {
  const t = town();
  const feature = touchAt(t, { x: 0, z: 0 });
  t.leader.position.set(SPRING.x + SEATS[0].x, 0, SPRING.z + SEATS[0].z);
  feature.target(at(t)).use();
  assert.equal(new Set(t.characters.map((c) => `${c.position.x},${c.position.z}`)).size, 4);
  assert.ok(feature.drive(t.characters[1]));
  assert.equal(feature.busy.label, "立つ");
  feature.step(0.1, NOW);
  assert.ok(t.characters.every((c) => c.position.y > 0));
  feature.busy.use();
  assert.ok(t.characters.every((c) => c.position.y === 0 && c.ground === 0));
  assert.equal(feature.busy, null);
  assert.equal(feature.drive(t.characters[1]), null);
});

test("座っている間に、ほかの遊びで運ばれるか操作する子が替わると、みんな立ち、運ばれた場所は変わらない", () => {
  for (const change of [(t) => t.leader.position.set(0, 0, 0), (t) => (t.leader = t.characters[1])]) {
    const t = town();
    const feature = touchAt(t, { x: 0, z: 0 });
    t.leader.position.set(SPRING.x + SEATS[0].x, 0, SPRING.z + SEATS[0].z);
    feature.target(at(t)).use();
    change(t);
    const { x, z } = t.leader.position;
    feature.step(0.1, NOW);
    assert.equal(feature.sitting, false);
    assert.deepEqual([t.leader.position.x, t.leader.position.z], [x, z]);
    assert.ok(t.characters.every((c) => c.ground === 0));
  }
});

test("谷のどの端に立っても、弾むきのこが見える", () => {
  const t = town();
  const feature = touchAt(t, { x: 0, z: 0 });
  for (let i = 0; i < 12; i++) {
    t.leader.position.set(VALLEY.x + Math.sin(i / 2) * VALLEY.r, 0, VALLEY.z + Math.cos(i / 2) * VALLEY.r);
    feature.step(0.1, NOW);
    assert.ok(t.scene.children[0].visible);
  }
});
