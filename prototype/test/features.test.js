import assert from "node:assert/strict";
import { test } from "node:test";
import { openDrawer } from "../src/drawer.ts";
import { Features } from "../src/features.ts";

const memory = () => {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), kept };
};

test("遊びごとの記録は、ほかの遊びとお店の記録に混ざらない", () => {
  const storage = memory();
  storage.setItem("chiikawa-town", "お店の記録");
  assert.equal(openDrawer(storage, "a").write({ n: 1 }), true);
  openDrawer(storage, "b").write([2]);
  assert.deepEqual(openDrawer(storage, "a").read(), { n: 1 });
  assert.deepEqual(openDrawer(storage, "b").read(), [2]);
  assert.equal(storage.getItem("chiikawa-town"), "お店の記録");
});

test("記録が無い、壊れている、保存できないときも、遊びは止まらない", () => {
  const storage = memory();
  storage.setItem("chiikawa-town:a", "{こわれた");
  assert.equal(openDrawer(storage, "a").read(), null);
  assert.equal(openDrawer(null, "a").read(), null);
  assert.equal(openDrawer(null, "a").write({}), false);
  assert.equal(openDrawer({ setItem() { throw new Error("満杯"); } }, "a").write({}), false);
});

test("行動ボタンは、足した遊びのうちいちばん近い相手を選ぶ", () => {
  const features = new Features([{ id: "a", target: () => ({ gap: 2, label: "遠い" }) }, { id: "b" }, { id: "c", target: () => null }]);
  features.add({ id: "d", target: ({ x }) => ({ gap: x, label: "近い" }) });
  assert.equal(features.target({ x: 1 }).label, "近い");
  assert.equal(features.target({ x: 3 }).label, "遠い");
  assert.equal(new Features().target({ x: 0 }), null);
});

test("画面を開いている遊びだけを閉じる", () => {
  const closed = [];
  const feature = (id, open) => ({ id, open, close: () => closed.push(id) });
  const features = new Features([feature("a", false), feature("b", true)]);
  assert.equal(features.open, true);
  assert.equal(features.panel.id, "b");
  features.close();
  assert.deepEqual(closed, ["b"]);
});

test("遊びが何も持たなければ、町のふだんの動きを変えない", () => {
  const features = new Features([{ id: "a" }]);
  assert.deepEqual([features.open, features.busy, features.action, features.shot], [false, null, null, null]);
  assert.deepEqual(features.solids, []);
  features.step(1 / 60, {});
  features.close();
});

const TICK = 1 / 60;
const now = { indoors: false, paused: false };
/** 始めの一斉に進む1回を済ませた町と、そのあとに受け取った dt の記録。 */
function steppedTown(...features) {
  const got = features.map(() => []);
  const town = new Features(features.map((feature, i) => ({ ...feature, step: (dt) => got[i].push(dt) })));
  town.step(TICK, now);
  got.forEach((list) => list.splice(0));
  return { town, got };
}

test("間を空ける遊びは回数が減り、受け取る時間の合計は毎刻みの遊びと変わらない", () => {
  const { town, got: [often, slow] } = steppedTown({}, { every: 1 / 15 });
  for (let i = 0; i < 240; i++) town.step(TICK, now);
  town.hurry();
  town.step(TICK, now);
  assert.equal(often.length, 241);
  assert.ok(slow.length >= 60 && slow.length <= 62, `${slow.length}回`);
  const sum = (list) => list.reduce((total, dt) => total + dt, 0);
  assert.ok(Math.abs(sum(slow) - sum(often)) < 1e-9);
});

test("間を空ける遊びどうしは、同じ刻みに重ならない", () => {
  const { town, got } = steppedTown(...Array.from({ length: 4 }, () => ({ every: 1 / 15 })));
  for (let i = 0; i < 40; i++) {
    const before = got.map(({ length }) => length);
    town.step(TICK, now);
    assert.ok(got.filter(({ length }, k) => length > before[k]).length <= 1);
  }
});

test("部屋の出入り、画面の開け閉め、時間を止めた描き直しは、間を空ける遊びにもすぐ伝わる", () => {
  const { town, got: [slow] } = steppedTown({ every: 1 });
  town.step(TICK, now);
  assert.equal(slow.length, 0);
  town.step(TICK, { indoors: true, paused: false });
  assert.equal(slow.length, 1);
  town.step(TICK, { indoors: true, paused: true });
  assert.equal(slow.length, 2);
  town.step(0, { indoors: true, paused: true });
  assert.deepEqual([slow.length, slow.at(-1)], [3, 0]);
});

test("毎刻みに戻った遊びは、待たずに次の刻みから進む", () => {
  let every = 1;
  const steps = [];
  const town = new Features([{ get every() { return every; }, step: (dt) => steps.push(dt) }]);
  town.step(TICK, now);
  town.step(TICK, now);
  every = 0;
  town.step(TICK, now);
  assert.equal(steps.length, 2);
  assert.ok(Math.abs(steps[1] - TICK * 2) < 1e-9);
});

test("仲間の動きは引き受けた遊びのものになり、休む所はどの遊びも許したときだけになる", () => {
  const features = new Features([{ id: "a" }, { id: "b", drive: (c) => (c === "x" ? { speed: 1 } : null), mayRest: (p) => p > 0 }]);
  assert.deepEqual(features.drive("x"), { speed: 1 });
  assert.equal(features.drive("y"), null);
  assert.deepEqual([features.mayRest(1), features.mayRest(-1)], [true, false]);
  assert.equal(new Features().mayRest(-1), true);
});
