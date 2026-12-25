import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import * as THREE from "three";

/** 画面の部品の代わり。そり小屋の画面のボタンを押せるだけの物。 */
class Element {
  children = [];
  listeners = {};
  style = {};
  dataset = {};
  hidden = false;
  classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  getContext = () => new Proxy({}, { get: (_, name) => (name === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute() {}
  addEventListener(type, use) { this.listeners[type] = use; }
  /** 題が text で始まるボタンを、ページの中から探して押す。 */
  press(text) {
    const find = (item) => (item.children?.some((child) => typeof child === "string" && child.startsWith(text)) && item.listeners.click ? item
      : item.children?.map(find).find(Boolean));
    find(this).listeners.click();
  }
}
const page = () => Object.assign(new Element(), { head: new Element(), body: new Element(), createElement: () => new Element(), activeElement: null });
globalThis.document = /** @type {any} */ (page());
globalThis.addEventListener = () => {};

const AREAS = await import("../src/areas/index.js");
const { COUNTER, HUT } = await import("../src/areas/mountain/sled.ts");
const { Car } = await import("../src/car.js");
const looseFeature = await import("../src/features/loose.js");
const sledFeature = await import("../src/features/sled.js");
const { rampsIn } = await import("../src/loose.ts");
const { MissionBoard } = await import("../src/missions.ts");
const { Shop } = await import("../src/shop.ts");
const { useGround } = await import("../src/terrain.ts");
const { TICK_SECONDS } = await import("../src/ticks.ts");
const { createWorld } = await import("../src/world.ts");

const world = createWorld(Object.values(AREAS));
const mountain = world.areas.find(({ id }) => id === "mountain");
const at = ({ x, z }) => ({ x: mountain.center.x + x, z: mountain.center.z + z });
before(() => useGround(world.heightAt));
after(() => useGround(null));

/** お金と持ち物を持った子が、山にいる町。 */
function townWith({ car = null } = {}) {
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const wallet = { money: 500, done: { 朝市の荷上げ: 2 }, rank: 0 };
  const shop = new Shop(wallet, 4, storage);
  shop.receive("rod");
  shop.kits = 2;
  /** お金と持ち物の、保存される形。 */
  const belongings = () => {
    shop.save();
    return [...memory].filter(([key]) => !key.startsWith("chiikawa-town:")).map(([, value]) => value).join();
  };
  const said = [];
  const position = new THREE.Vector3();
  const leader = {
    name: "ちい", position, object: { visible: true }, riding: false,
    startRiding() { this.riding = true; }, ride() {}, getOff(p) { this.riding = false; position.set(p.x, 0, p.z); },
  };
  const board = new MissionBoard(mountain.missions, wallet);
  const views = world.areas.map(() => ({ whenBuilt() {} }));
  /** 遊びが建てる、通れない物。 */
  const solids = [];
  const features = new Map();
  const town = {
    world, areas: world.areas, bounds: world.bounds, scene: new THREE.Scene(), storage, shop, wallet, leader, board, views, said,
    near: [], solids, characters: [leader], cars: car ? [car] : [], driving: car, seated: [], held: {},
    camera: new THREE.PerspectiveCamera(), view: { yaw: 0, pitch: 0.3, distance: 4, target: null, sinceDrag: 0 },
    propBreak: {}, debris: { moveWith() {} }, destruction: { standing: (list) => list }, features,
    obstacles: () => [...mountain.obstacles, ...solids], movers: () => [], say: (text) => said.push(text),
    hud: { announce: (event) => said.push(event.type) }, around: { visit() {} },
  };
  return { ...town, town, belongings };
}

const counter = at(COUNTER);
const PLAYS = [["自由にすべっていて", "自由にすべる"], ["時間を競っている途中で", "やさしいコース"]];

for (const [name, choice] of PLAYS) {
  test(`${name}そりで転んでも、そりを降りても、お金と持ち物は変わらない`, () => {
    globalThis.document = /** @type {any} */ (page());
    const { town, belongings, said, board, leader, held } = townWith();
    const sled = sledFeature.create(town);
    town.solids.push(...sled.solids);
    const before = belongings();
    const step = () => {
      if (board.active) board.update(TICK_SECONDS, sled.sled ?? leader.position);
      sled.step(TICK_SECONDS, { indoors: false, paused: false });
    };
    leader.position.set(counter.x, 0, counter.z);
    sled.target({ ...counter, indoors: false }).use();
    document.body.press(choice);
    // 時間を競う依頼は、次の刻みで始まってから乗る
    if (board.requested) board.update(TICK_SECONDS, leader.position);
    step();
    assert.ok(sled.sled, "そりに乗れていない");

    const hut = at(HUT);
    Object.assign(sled.sled, { x: hut.x, z: hut.z + HUT.r + 1.5, heading: Math.PI, speed: 6 });
    held.forward = true;
    for (let i = 0; i < 60 && !said.some((text) => text.startsWith("ころん")); i++) step();
    assert.ok(said.some((text) => text.startsWith("ころん")), "転んでいない");
    assert.equal(belongings(), before);

    held.forward = false;
    for (let i = 0; i < 120; i++) step();
    sled.busy.use();
    assert.equal(sled.sled, null);
    assert.equal(board.active, false);
    assert.equal(belongings(), before);
  });
}

test("車で跳んで着地に失敗しても、起こして走り出すまで、お金と持ち物は変わらない", async () => {
  globalThis.document = /** @type {any} */ (page());
  const [ramp] = rampsIn(mountain);
  const [sin, cos] = [Math.sin(ramp.heading), Math.cos(ramp.heading)];
  const short = 5 - ramp.length / 2;
  const car = new Car("#ffffff", ramp.x - sin * short, ramp.z - cos * short, ramp.heading, false);
  car.state.speed = 8;
  const { town, belongings, features } = townWith({ car });
  const loose = await looseFeature.create(town);
  features.set("loose", loose);
  const sled = sledFeature.create(town);
  const before = belongings();
  const drive = (input, seconds) => {
    for (let i = 0; i < seconds / TICK_SECONDS; i++) {
      car.update(TICK_SECONDS, input, mountain.obstacles, world.bounds);
      loose.step(TICK_SECONDS, { indoors: false, paused: false });
      sled.step(TICK_SECONDS, { indoors: false, paused: false });
    }
  };

  drive({ forward: true }, 1.5);
  drive({ brake: true }, 4);
  assert.ok(car.tumbling, "着地に失敗していない");
  assert.equal(belongings(), before);

  assert.equal(loose.busy?.label, "車を起こす");
  loose.busy.use();
  drive({}, 1);
  assert.equal(car.tumbling, false);
  const from = { x: car.state.x, z: car.state.z };
  drive({ forward: true }, 2);
  assert.ok(Math.hypot(car.state.x - from.x, car.state.z - from.z) > 1, "走り出せない");
  assert.equal(belongings(), before);
});
