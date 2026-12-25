import assert from "node:assert/strict";
import { test } from "node:test";
import { CREATURES } from "../../creatures.ts";
import { POOLS } from "./cape.ts";
import { TIDE_SHAPES } from "./tidepool-art.ts";
import { CAR_REACH, HIDE_SECONDS, STILL_SECONDS, TIDE_CREATURES, tideOf, TidePools } from "./tidepool.ts";

const WALK = 0.9;
const RUN = 2.4;
const DAY = 0;
const NIGHT = 1;
const POOL = { x: 0, z: 0, r: 1.5, creatures: ["hitode", "yadokari", "uni"] };
const beside = { x: 2, z: 0 };
const far = { x: 20, z: 0 };

/** 同じ所で同じ動きを seconds 秒続け、起きた出来事を返す。 */
function spend(pools, seconds, watcher, { night = DAY, found = new Set() } = {}) {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += 0.1) {
    const event = pools.update(0.1, watcher, night, found, () => 0);
    if (event) events.push(event);
  }
  return events;
}
const still = (at) => ({ ...at, speed: 0 });

test("潮だまりの生き物は4種類以上で、ほかの図鑑の生き物と id も名前も重ならない", () => {
  assert.ok(TIDE_CREATURES.length >= 4);
  const others = CREATURES.filter(({ place }) => place !== "tidepool");
  for (const key of ["id", "name"]) {
    const all = [...others, ...TIDE_CREATURES].map((c) => c[key]);
    assert.equal(new Set(all).size, all.length, key);
  }
});

test("すべての種類に、種類ごとに違う形の図鑑の絵がある", () => {
  assert.equal(new Set(TIDE_CREATURES.map(({ look }) => look.shape)).size, TIDE_CREATURES.length);
  for (const { id, look: { shape, main, sub } } of TIDE_CREATURES) assert.doesNotMatch(TIDE_SHAPES[shape](main, sub), /undefined|NaN/, id);
});

test("そばで少しじっとすると、1種類だけ見つかる", () => {
  const pools = new TidePools([POOL]);
  assert.deepEqual(spend(pools, STILL_SECONDS - 0.2, still(beside)), []);
  assert.deepEqual(spend(pools, 1, still(beside)), [{ type: "found", id: "hitode", pool: 0 }]);
  assert.deepEqual(spend(pools, 10, still(beside)), []);
});

test("いったん離れてから近づくと、まだ見つけていない生き物が見つかる", () => {
  const pools = new TidePools([POOL]);
  const found = new Set(["hitode"]);
  spend(pools, 3, still(beside), { found });
  spend(pools, 1, still(far), { found });
  assert.equal(spend(pools, 3, still(beside), { found })[0].id, "yadokari");
});

test("歩いて近づいても隠れない", () => {
  const pools = new TidePools([POOL]);
  assert.deepEqual(spend(pools, 3, { ...beside, speed: WALK }), []);
  assert.equal(pools.isHidden(0), false);
});

test("走って近づくと隠れ、しばらくじっと待つと出てきて見つかる", () => {
  const pools = new TidePools([POOL]);
  assert.deepEqual(spend(pools, 1, { ...beside, speed: RUN }), [{ type: "hidden", pool: 0 }]);
  assert.deepEqual(spend(pools, HIDE_SECONDS - 0.2, still(beside)), []);
  assert.equal(pools.isHidden(0), true);
  assert.equal(spend(pools, STILL_SECONDS + 0.5, still(beside))[0].type, "found");
});

test("車が近くに来ると隠れ、車からは見つからない", () => {
  const pools = new TidePools([POOL]);
  assert.equal(spend(pools, 1, { x: POOL.r + CAR_REACH - 1, z: 0, speed: 0, driving: true })[0].type, "hidden");
  assert.deepEqual(spend(pools, 10, { ...still(beside), driving: true }).filter((e) => e.type === "found"), []);
});

test("空を飛んでいる間は見つからない", () => {
  assert.deepEqual(spend(new TidePools([POOL]), 5, { ...still(beside), flying: true }), []);
});

test("昼の生き物は夜に出ず、夜の生き物は昼に出ない", () => {
  for (const { night, wrong } of [{ night: DAY, wrong: "night" }, { night: NIGHT, wrong: "day" }]) {
    const pools = new TidePools([POOL]);
    const found = new Set();
    for (let i = 0; i < 4; i++) {
      for (const event of spend(pools, 3, still(beside), { night, found })) {
        assert.notEqual(tideOf(event.id).time, wrong);
        found.add(event.id);
      }
      spend(pools, 1, still(far), { night, found });
    }
    assert.equal(found.size, 2);
  }
});

test("岬の潮だまりを昼と夜に回ると、すべての種類が見つかる", () => {
  const pools = new TidePools(POOLS);
  const found = new Set();
  for (const night of [DAY, NIGHT]) {
    for (let round = 0; round < 3; round++) {
      for (const pool of POOLS) {
        spend(pools, 1, still(far), { night, found });
        for (const event of spend(pools, 3, still({ x: pool.x + pool.r + 0.5, z: pool.z }), { night, found })) found.add(event.id);
      }
    }
  }
  assert.deepEqual([...found].sort(), TIDE_CREATURES.map(({ id }) => id).sort());
});
