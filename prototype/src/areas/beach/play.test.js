// 町に登録する前の遊びを、町の窓口の代わりにつないで確かめる。
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";

/** 画面の部品の代わり。押す操作は click() で起こす。 */
class Element {
  children = [];
  hidden = false;
  classList = { add() {}, remove() {} };
  getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
  append(...items) { this.children.push(...items); }
  replaceChildren() { this.children = []; }
  setAttribute() {}
  addEventListener(type, listener) { this[type] = listener; }
  getBoundingClientRect() { return {}; }
}
globalThis.document = /** @type {any} */ ({ createElement: () => new Element(), body: new Element() });

const { create: createSnackBar } = await import("../../features/snack-bar.js");
const { create: createTidepool } = await import("../../features/tidepool.js");
const { Shop } = await import("../../shop.ts");
const { ORDER, POOLS, SEATS } = await import("./cape.ts");
const { SNACKS } = await import("./snack-bar.ts");

const center = { x: 100, z: 200 };

function character() {
  const object = new THREE.Group();
  for (const name of ["Body", "Head", "ArmL", "ArmR", "LegL", "LegR"]) object.add(Object.assign(new THREE.Object3D(), { name }));
  return { object, position: object.position, speed: 0, depth: 0, tumbling: 0, flying: false, following: false, ground: 0, verticalSpeed: 0 };
}

function fakeTown({ together = false } = {}) {
  const characters = [character(), character(), character()];
  const wallet = { money: 100 };
  const said = [];
  const found = new Set();
  const record = (id) => !found.has(id) && Boolean(found.add(id));
  return {
    characters, wallet, said, found, together,
    leader: characters[0], driving: null, concert: false, occupied: false, night: 0,
    board: { active: false }, view: { yaw: 1, pitch: 0.2 },
    shop: new Shop(wallet, 4), scene: new THREE.Group(), world: { areas: [{ id: "beach", center }] },
    listener: { emit() {} }, say: (text) => said.push(text),
    features: { get: () => ({ record, guide: { found } }) },
  };
}

const moveTo = (who, { x, z }) => who.position.set(x + center.x, 0, z + center.z);
const run = (feature, seconds) => {
  for (let t = 0; t < seconds; t += 0.1) feature.step(0.1, { indoors: false, paused: false });
};

function order(town) {
  const bar = createSnackBar(town);
  moveTo(town.leader, ORDER);
  const target = bar.target({ ...town.leader.position, indoors: false });
  target.use();
  return bar;
}
const press = (name) => {
  const body = /** @type {any} */ (globalThis.document.body).children.at(-1).children.at(-1);
  body.children.map((p) => p.children.at(-1)).find((button) => button.children[0].startsWith(name)).click();
};

test("海の家で注文すると仲間といすに座って食べ、代金は1人分で、立つと歩ける所に戻る", () => {
  const town = fakeTown({ together: true });
  const bar = order(town);
  press("かき氷");
  assert.equal(bar.open, false);
  run(bar, 5);
  town.characters.forEach((c, i) => assert.deepEqual([c.position.x, c.position.z], [SEATS[i].x + center.x, SEATS[i].z + center.z]));
  assert.equal(town.wallet.money, 100 - SNACKS.kakigori.price);
  assert.equal(bar.busy.label, "立つ");
  bar.busy.use();
  assert.equal(bar.busy, null);
  assert.ok(town.characters.every((c) => c.position.y === 0 && c.ground === 0));
  assert.deepEqual(town.view, { yaw: 1, pitch: 0.2 });
});

test("お金が足りなければ、座らずに知らせる", () => {
  const town = fakeTown();
  town.wallet.money = 0;
  const bar = order(town);
  press("焼きそば");
  assert.equal(bar.busy, null);
  assert.match(town.said.at(-1), /足りない/);
});

test("潮だまりのそばでじっとすると、図鑑に記録して知らせる", () => {
  const town = fakeTown();
  const tidepool = createTidepool(town);
  const [pool] = POOLS;
  moveTo(town.leader, { x: pool.x + pool.r + 0.5, z: pool.z });
  run(tidepool, 3);
  assert.deepEqual([...town.found], [pool.creatures[0]]);
  assert.match(town.said.at(-1), /を見つけた/);
});
