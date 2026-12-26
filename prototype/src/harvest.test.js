import assert from "node:assert/strict";
import { test } from "node:test";
import { openDrawer } from "./drawer.ts";
import { BAKE_SECONDS, BAKED_IDS, CARRY_LIMIT, HANDFUL, Harvest, RECIPES, REGROW_SECONDS } from "./harvest.ts";
import { DISHES } from "./meal.ts";

function boxed() {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  return { kept, open: () => new Harvest(openDrawer(storage, "harvest"), 2) };
}
const stocked = (open) => {
  const harvest = open();
  for (const material of /** @type {const} */ (["flower", "tea", "flour"])) harvest.gain(material);
  return harvest;
};

test("摘むと2つもらえ、その所は60秒たつまで摘めない。ほかの所は摘める", () => {
  const harvest = boxed().open();
  assert.equal(harvest.pick(0, "flower"), HANDFUL);
  assert.equal(harvest.pick(0, "flower"), 0);
  assert.equal(harvest.pick(1, "tea"), HANDFUL);
  harvest.update(REGROW_SECONDS - 1);
  assert.equal(harvest.ripe(0), false);
  harvest.update(1);
  assert.equal(harvest.pick(0, "flower"), HANDFUL);
  assert.deepEqual(harvest.materials, { flower: 4, tea: 2, flour: 0 });
});

test("持てる数を超えない。持てないときは、摘んだことにならない", () => {
  const harvest = boxed().open();
  for (let i = 0; i < CARRY_LIMIT; i++) harvest.gain("tea");
  assert.equal(harvest.materials.tea, CARRY_LIMIT);
  assert.equal(harvest.pick(0, "tea"), 0);
  assert.equal(harvest.ripe(0), true);
});

test("石がまで焼ける里の食べ物は3種類で、どれも1つ分の材料がそろえば焼ける", () => {
  assert.equal(BAKED_IDS.length, 3);
  for (const id of BAKED_IDS) {
    const harvest = stocked(boxed().open);
    assert.ok(DISHES[id].name);
    assert.equal(harvest.bake(id), true);
    assert.equal(harvest.update(BAKE_SECONDS - 0.1), null);
    assert.equal(harvest.update(0.2), id);
    assert.equal(harvest.foods[id], 1);
    for (const [material, count] of Object.entries(harvest.materials)) assert.equal(count, HANDFUL - (RECIPES[id][material] ?? 0));
  }
});

test("材料が足りないとき、焼いている途中のときは、焼き始められず、材料も減らない", () => {
  const harvest = boxed().open();
  harvest.gain("flower");
  assert.deepEqual(harvest.lacks("petalbread"), ["flour"]);
  assert.equal(harvest.bake("petalbread"), false);
  assert.equal(harvest.materials.flower, HANDFUL);
  harvest.gain("flour");
  harvest.gain("tea");
  assert.equal(harvest.bake("petalbread"), true);
  assert.equal(harvest.bake("teacookie"), false);
  assert.equal(harvest.materials.tea, HANDFUL);
});

test("摘んだ物、焼いた物、焼いた回数は、開き直しても残る", () => {
  const { open } = boxed();
  const harvest = stocked(open);
  harvest.bake("petalbread");
  harvest.update(BAKE_SECONDS);
  const again = open();
  assert.deepEqual([again.materials, again.foods, again.baked], [harvest.materials, harvest.foods, harvest.baked]);
  assert.equal(again.eat("petalbread"), true);
  assert.equal(again.eat("petalbread"), false);
  const last = open();
  assert.equal(last.foods.petalbread, 0);
  assert.equal(last.baked.petalbread, 1);
});

test("焼いている途中で閉じても、材料は減っていない", () => {
  const { open } = boxed();
  stocked(open).bake("flowercake");
  assert.deepEqual(open().materials, { flower: 2, tea: 2, flour: 2 });
});

test("記録が壊れていても、何も持っていない所から始められる", () => {
  for (const saved of ["{", "3", '{"materials":{"flower":-1,"tea":"x","flour":1.5},"foods":7}']) {
    const { kept, open } = boxed();
    kept.set("chiikawa-town:harvest", saved);
    assert.deepEqual(open().materials, { flower: 0, tea: 0, flour: 0 });
  }
});
