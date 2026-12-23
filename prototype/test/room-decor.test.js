import assert from "node:assert/strict";
import { test } from "node:test";
import { openDrawer } from "../src/drawer.js";
import { RoomDecor } from "../src/room-decor.ts";
import { Shop } from "../src/shop.js";

function memory(entries = {}) {
  const items = new Map(Object.entries(entries));
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
}

const open = (storage) => {
  const shop = new Shop({ money: 0, done: {}, rank: 0 }, 4, storage);
  return { shop, rooms: new RoomDecor(shop, openDrawer(storage, "rooms")) };
};

/** 部屋を複数にする前の版が残した記録。 */
const OLD = JSON.stringify({
  money: 500, owned: ["vase", "bookshelf", "cave"], enabled: [], hats: [null, null, null, null], clothes: [null, null, null, null], kits: 0,
  room: { spots: { "back-left": "bookshelf", right: "vase" }, theme: "cave" },
});

test("これまでに飾ったおうちは、そのまま丸いおうちに残る", () => {
  const { rooms } = open(memory({ "chiikawa-town": OLD }));
  assert.deepEqual(rooms.of("home"), { spots: { "back-left": "bookshelf", right: "vase" }, theme: "cave" });
  for (const id of ["chiikawa", "hachiware", "usagi", "momonga"]) assert.deepEqual(rooms.of(id), { spots: {}, theme: null });
});

test("4つの部屋は別々に飾れて、同じ家具を同時に使え、開き直しても残る", () => {
  const storage = memory({ "chiikawa-town": OLD });
  const { rooms } = open(storage);
  rooms.decorate("chiikawa", "left", "vase");
  rooms.decorate("hachiware", "right", "vase");
  rooms.decorate("usagi", "back-left", "bookshelf");
  rooms.paint("momonga", "cave");
  const again = open(storage).rooms;
  assert.deepEqual(again.of("chiikawa"), { spots: { left: "vase" }, theme: null });
  assert.deepEqual(again.of("hachiware"), { spots: { right: "vase" }, theme: null });
  assert.deepEqual(again.of("usagi"), { spots: { "back-left": "bookshelf" }, theme: null });
  assert.deepEqual(again.of("momonga"), { spots: {}, theme: "cave" });
  assert.deepEqual(again.of("home"), { spots: { "back-left": "bookshelf", right: "vase" }, theme: "cave" });
});

test("丸いおうちの飾りは、これまでと同じ記録に残す", () => {
  const storage = memory({ "chiikawa-town": OLD });
  open(storage).rooms.decorate("home", "right", null);
  assert.deepEqual(JSON.parse(storage.getItem("chiikawa-town")).room.spots, { "back-left": "bookshelf" });
  assert.equal(storage.getItem("chiikawa-town:rooms"), null);
});

test("壊れた記録や、持っていない家具の記録でも起動でき、置ける物だけが残る", () => {
  for (const broken of ["{", "[]", "3", JSON.stringify({ chiikawa: { spots: { left: "plush", center: "vase" }, theme: "matsuri" } })]) {
    const { rooms } = open(memory({ "chiikawa-town": OLD, "chiikawa-town:rooms": broken }));
    assert.deepEqual(rooms.of("chiikawa"), { spots: {}, theme: null }, broken);
  }
});

test("保存できない環境でも、開いている間は飾れる", () => {
  const { shop, rooms } = open(null);
  shop.receive("acorn");
  rooms.decorate("momonga", "left", "acorn");
  assert.deepEqual(rooms.of("momonga").spots, { left: "acorn" });
  assert.equal(rooms.kept, false);
});
