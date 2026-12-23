import assert from "node:assert/strict";
import { test } from "node:test";
import { RESERVED } from "../src/areas/meadow/outskirts.js";
import { SHOPPING_SOLIDS, STOREFRONTS } from "../src/areas/meadow/shopping.ts";
import { DISHES } from "../src/meal.ts";
import { doorsOf, ROOMS, roomOf } from "../src/rooms.ts";
import { resolveInRoom } from "../src/room.ts";
import { GOODS, ITEMS, Shop, STORES } from "../src/shop.ts";

const SPECIALTY = Object.values(STORES).filter(({ id }) => id !== "general");
const stocked = (store) => GOODS.filter((item) => store.sells(item));

function memoryStorage() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
}

test("おみせは、商店街ができる前に買えた品を、同じ値段ですべて売る", () => {
  const before = {
    pudding: 50, ribbon: 150, straw: 300, crown: 1200, apron: 200, happi: 400, cape: 600, pajama: 800, dino: 1200, star: 1500,
    turbo: 500, gold: 800, kit: 80, propeller: 400, rod: 200, net: 150,
    vase: 100, rug: 200, painting: 250, lamp: 350, bookshelf: 600, plush: 900, cave: 1200, matsuri: 1500,
  };
  assert.deepEqual(Object.fromEntries(stocked(STORES.general).map(({ id, price }) => [id, price])), before);
});

test("商店街は服屋、家具屋、パン屋、おもちゃ屋の4軒で、店の id は部屋の id と同じ", () => {
  assert.deepEqual(SPECIALTY.map(({ id }) => id), ["clothesShop", "furnitureShop", "bakery", "toyShop"]);
  assert.deepEqual(ROOMS.filter(({ counter }) => counter).map(({ id }) => id), SPECIALTY.map(({ id }) => id));
  assert.deepEqual(STOREFRONTS.map(({ room }) => room), SPECIALTY.map(({ id }) => id));
});

test("どの店の品も、値段どおりにお金が減り、同じ保存の形で開き直せる", () => {
  for (const store of SPECIALTY) {
    assert.ok(stocked(store).length >= 3, store.id);
    for (const { id, kind, price } of stocked(store)) {
      const storage = memoryStorage();
      const wallet = { money: price };
      const shop = new Shop(wallet, 4, storage);
      assert.equal(shop.choose(id, 1), "bought", `${store.id} ${id}`);
      assert.equal(wallet.money, 0, id);
      const reopened = new Shop({ money: 0 }, 4, storage);
      assert.equal(reopened.wallet.money, 0, id);
      assert.equal(reopened.owned.has(id), kind !== "snack", id);
    }
  }
});

test("パン屋の新しいパンは、それぞれの効き目が決まった時間だけ効く", () => {
  const breads = stocked(STORES.bakery).filter(({ only }) => only === "bakery");
  assert.ok(breads.length >= 3);
  for (const { id, price, effect, seconds } of breads) {
    const shop = new Shop({ money: price }, 4);
    shop.choose(id, 0);
    assert.equal(shop.effect.kind, effect, id);
    assert.equal(shop.effect.left, seconds, id);
  }
});

test("おもちゃ屋の新しい家具は、買うと部屋に飾れて、開き直しても残る", () => {
  const toys = stocked(STORES.toyShop).filter(({ only }) => only === "toyShop");
  assert.ok(toys.length >= 3);
  const storage = memoryStorage();
  const shop = new Shop({ money: 5000 }, 4, storage);
  for (const { id } of toys) {
    shop.choose(id, 0);
    shop.decorate("left", id);
    assert.equal(new Shop({ money: 0 }, 4, storage).room.spots.left, id);
  }
});

test("品の id は、食事の品も含めて重ならない", () => {
  const ids = [...ITEMS.map(({ id }) => id), ...Object.keys(DISHES)];
  assert.equal(new Set(ids).size, ids.length);
});

test("4軒の建物と通りの物は、商店街に空けた場所の中にある", () => {
  const { minX, maxX, minZ, maxZ } = RESERVED.shopping;
  for (const o of SHOPPING_SOLIDS) {
    assert.ok(o.x - o.r >= minX && o.x + o.r <= maxX && o.z - o.r >= minZ && o.z + o.r <= maxZ, JSON.stringify(o));
  }
});

test("4軒の扉の前は、建物や通りの物に重ならない", () => {
  for (const door of doorsOf([{ center: { x: 0, z: 0 }, local: { landmarks: STOREFRONTS } }])) {
    for (const o of SHOPPING_SOLIDS) assert.ok(Math.hypot(o.x - door.x, o.z - door.z) - o.r > 0.5, door.room.id);
  }
});

test("どの店でも、帳場の前まで歩いて行けて、扉の前や立ち位置からは買い物にならない", () => {
  for (const { id } of SPECIALTY) {
    const room = roomOf(id);
    const { x, z, reach } = room.counter;
    const near = resolveInRoom({ x, z }, room);
    assert.ok(Math.hypot(near.x - x, near.z - z) < reach, id);
    for (const spot of room.standing) assert.ok(Math.hypot(spot.x - x, spot.z - z) > reach, id);
  }
});
