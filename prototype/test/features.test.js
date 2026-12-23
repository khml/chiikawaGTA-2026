import assert from "node:assert/strict";
import { test } from "node:test";
import { openDrawer } from "../src/drawer.js";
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

test("仲間の動きは引き受けた遊びのものになり、休む所はどの遊びも許したときだけになる", () => {
  const features = new Features([{ id: "a" }, { id: "b", drive: (c) => (c === "x" ? { speed: 1 } : null), mayRest: (p) => p > 0 }]);
  assert.deepEqual(features.drive("x"), { speed: 1 });
  assert.equal(features.drive("y"), null);
  assert.deepEqual([features.mayRest(1), features.mayRest(-1)], [true, false]);
  assert.equal(new Features().mayRest(-1), true);
});
