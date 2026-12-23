import assert from "node:assert/strict";
import test from "node:test";
import { openDrawer } from "../src/drawer.js";
import {
  hasRecords, PLACE_GAP_SECONDS, PLACE_SECONDS, REST_SECONDS, SHOW_SECONDS, STEPS, Welcome, WALK_METERS,
} from "../src/welcome.ts";

function storageOf(records = {}) {
  const map = new Map(Object.entries(records));
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
  };
}

const open = (storage) => new Welcome(openDrawer(storage, "welcome"), hasRecords(storage));
const step = (id) => ({ kind: "step", id });
const tick = (welcome, seconds, place = null) => welcome.update(seconds, true, place);

test("記録がなければ、歩くところから案内する", () => {
  assert.deepEqual(tick(open(storageOf()), 0.1), step("walk"));
});

test("これまでのどの記録が1件あっても、始めの案内は出さない", () => {
  const keys = ["chiikawa-town", "chiikawa-town-photos", "chiikawa-town-sound", "chiikawa-town:rooms", "chiikawa-town:あとで増える遊び"];
  for (const key of keys) assert.equal(tick(open(storageOf({ [key]: "{}" })), 0.1), null, key);
});

test("このゲームと関係のない記録だけなら、案内を出す", () => {
  assert.equal(hasRecords(storageOf({ "other-app": "1" })), false);
});

test("始めたあとに遊びの記録が増えても、開き直すと続きから案内する", () => {
  const storage = storageOf();
  const first = open(storage);
  first.walked(WALK_METERS);
  storage.setItem("chiikawa-town", "{}");
  assert.equal(open(storage).current, "talk");
});

test("記録を残せない機器や、読めない機器でも、案内できる", () => {
  const broken = { get length() { throw new Error("使えない"); }, getItem: () => { throw new Error("使えない"); }, setItem: () => { throw new Error("使えない"); } };
  for (const storage of [null, broken]) assert.deepEqual(tick(open(storage), 0.1), step("walk"));
});

test("壊れた案内の記録でも起動でき、知らない項目は捨てる", () => {
  const storage = storageOf({ "chiikawa-town:welcome": JSON.stringify({ state: "active", achieved: ["walk", "fly", 3], base: -1, seen: "x" }) });
  const welcome = open(storage);
  assert.deepEqual([...welcome.achieved], ["walk"]);
  assert.equal(welcome.base, 0);
  assert.equal(welcome.seen.size, 0);
});

test("できた順に次へ進み、全部できたら終わりの一言を出して、二度と出さない", () => {
  const storage = storageOf();
  const welcome = open(storage);
  const shown = [];
  for (const id of STEPS) {
    shown.push(tick(welcome, 0.1).id);
    welcome.achieve(id);
  }
  assert.deepEqual(shown, [...STEPS]);
  assert.deepEqual(tick(welcome, 0.1), { kind: "cheer" });
  assert.equal(tick(open(storage), 0.1), null);
});

test("先にできたことは、案内しない", () => {
  const welcome = open(storageOf());
  welcome.achieve("car");
  welcome.walked(WALK_METERS);
  welcome.achieve("talk");
  welcome.finished(1);
  assert.equal(welcome.current, "board");
});

test("歩く前に住人が話しかけても、話せたことにしない", () => {
  const welcome = open(storageOf());
  welcome.achieve("talk");
  welcome.walked(WALK_METERS);
  assert.equal(welcome.current, "talk");
});

test("できないままなら、しばらくで引っ込み、間をおいてまた出る", () => {
  const welcome = open(storageOf());
  assert.deepEqual(tick(welcome, SHOW_SECONDS), step("walk"));
  assert.equal(tick(welcome, REST_SECONDS), null);
  assert.deepEqual(tick(welcome, 1), step("walk"));
});

test("ほかの画面や遊びの間は何も出さず、表示の時間も進めない", () => {
  const welcome = open(storageOf());
  tick(welcome, SHOW_SECONDS - 1);
  assert.equal(welcome.update(100, false, "shop"), null);
  assert.deepEqual(tick(welcome, 0.5), step("walk"));
  assert.equal(welcome.seen.size, 0);
});

test("飛ばすと、開き直しても出ない", () => {
  const storage = storageOf();
  open(storage).skip();
  assert.equal(tick(open(storage), 0.1), null);
});

test("見直すと最初からになり、依頼は新しく1つ終えるまで済みにしない", () => {
  const welcome = open(storageOf({ "chiikawa-town": "{}" }));
  welcome.replay(4);
  assert.deepEqual(tick(welcome, 0.1), step("walk"));
  welcome.finished(4);
  assert.ok(!welcome.achieved.has("quest"));
  welcome.finished(5);
  assert.ok(welcome.achieved.has("quest"));
});

test("場所は1度だけ紹介し、開き直しても繰り返さない", () => {
  const storage = storageOf({ "chiikawa-town": "{}" });
  const welcome = open(storage);
  assert.deepEqual(tick(welcome, 0.1, "shop"), { kind: "place", id: "shop" });
  tick(welcome, PLACE_SECONDS);
  tick(welcome, PLACE_GAP_SECONDS);
  assert.equal(tick(welcome, 0.1, "shop"), null);
  assert.equal(tick(open(storage), 0.1, "shop"), null);
});

test("場所の紹介は、間をあけずに続けて出さない", () => {
  const welcome = open(storageOf({ "chiikawa-town": "{}" }));
  tick(welcome, 0.1, "shop");
  tick(welcome, PLACE_SECONDS);
  assert.equal(tick(welcome, 0.1, "garage"), null);
  tick(welcome, PLACE_GAP_SECONDS);
  assert.deepEqual(tick(welcome, 0.1, "garage"), { kind: "place", id: "garage" });
});

test("始めの案内の間に場所へ来ると、札は1枚のまま紹介に替わる", () => {
  const welcome = open(storageOf());
  tick(welcome, 0.1);
  assert.deepEqual(tick(welcome, 0.1, "works"), { kind: "place", id: "works" });
});
