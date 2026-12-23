import assert from "node:assert/strict";
import { test } from "node:test";
import {
  claim, FESTIVALS, Lanterns, LANTERNS, Market, ORDER_LENGTHS, PetalCatch, PETALS, SQUIRT, Squirt, STALL, STAND, VENUE,
} from "../src/areas/festival/seasons.ts";
import { festival } from "../src/areas/festival/area.ts";
import { FURNITURE } from "../src/decor.ts";
import { Shop } from "../src/shop.ts";
import { SEASONS } from "../src/weather.ts";

/** 決まった順に値を返す、くり返せる乱数。 */
const seeded = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const DT = 1 / 60;
const memory = () => {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
};

test("4つの季節に、それぞれ違うお祭りと、値段の無い飾りが1つずつある", () => {
  assert.equal(new Set(SEASONS.map((s) => FESTIVALS[s].name)).size, 4);
  const rewards = SEASONS.map((s) => FURNITURE.find(({ id }) => id === FESTIVALS[s].reward.id));
  assert.equal(new Set(rewards).size, 4);
  for (const [i, item] of rewards.entries()) {
    assert.match(item.id, /^season-/);
    assert.equal(item.price, undefined);
    assert.equal(item.name, FESTIVALS[SEASONS[i]].reward.name);
  }
});

test("もらった飾りは開き直しても残り、二重にはもらえない", () => {
  const storage = memory();
  const shop = new Shop({ money: 0 }, 4, storage);
  for (const season of SEASONS) {
    assert.equal(claim(shop, season), true);
    assert.equal(claim(shop, season), false);
  }
  shop.save();
  const reopened = new Shop({ money: 0 }, 4, storage);
  for (const season of SEASONS) {
    assert.ok(reopened.owned.has(FESTIVALS[season].reward.id));
    assert.equal(claim(reopened, season), false);
  }
});

test("会場は、道と、前からある依頼の開始地点や屋台をふさがない", () => {
  const places = [...festival.missions.map(({ start }) => start), ...festival.meals];
  for (const spot of [STALL, STAND, ...LANTERNS]) {
    assert.ok(festival.distanceToRoad(spot) > 2);
    for (const place of places) assert.ok(Math.hypot(place.x - spot.x, place.z - spot.z) > 2);
    for (const solid of festival.solids) assert.ok(Math.hypot(solid.x - spot.x, solid.z - spot.z) > solid.r + 1);
  }
});

test("春は、落ちてくる花びらの下へ歩き続けると集まりきる", () => {
  const game = new PetalCatch(seeded());
  const player = { ...VENUE };
  let event = null;
  while (event !== "clear" && event !== "over") {
    const petal = game.petals[0];
    if (petal) {
      const [dx, dz] = [petal.x - player.x, petal.z - player.z];
      const step = Math.min(1, (1.6 * DT) / (Math.hypot(dx, dz) || 1));
      player.x += dx * step;
      player.z += dz * step;
    }
    event = game.update(DT, player);
  }
  assert.equal(event, "clear");
  assert.equal(game.caught, PETALS.goal);
});

test("春は、会場の外で待っていると、時間切れで終わる", () => {
  const game = new PetalCatch(seeded());
  let event = null;
  for (let i = 0; i < (PETALS.seconds + 1) / DT && event !== "over"; i++) event = game.update(DT, { x: VENUE.x + 6, z: VENUE.z });
  assert.equal(event, "over");
  assert.equal(game.caught, 0);
});

test("夏は、ねらいが的に重なったときに押すと当たり、3つで終わる", () => {
  const game = new Squirt();
  const results = [];
  for (let i = 0; i < 60 / DT && results.at(-1) !== "clear"; i++) {
    game.update(DT);
    if (SQUIRT.targets.some((x, n) => !game.hit[n] && Math.abs(game.aim - x) < 0.05)) {
      const result = game.shoot();
      if (result) results.push(result);
    }
  }
  assert.deepEqual(results, ["hit", "hit", "clear"]);
});

test("夏は、水が落ちるまで次が出ず、外し続けると水が無くなって終わる", () => {
  const game = new Squirt();
  game.phase = Math.asin(0.35);
  assert.equal(game.shoot(), "miss");
  assert.equal(game.shoot(), null);
  const results = [];
  while (results.at(-1) !== "over") {
    game.rest = 0;
    results.push(game.shoot());
  }
  assert.equal(results.length, SQUIRT.shots - 1);
});

test("秋は、注文どおりの順に入れると、3回目で終わる。注文は回ごとに長くなる", () => {
  const game = new Market(seeded());
  const lengths = [];
  let result;
  while (result !== "clear") {
    assert.equal(game.pick(0), null, "注文を見ている間は入れられない");
    game.ready();
    const order = [...game.order];
    lengths.push(order.length);
    for (const item of order) result = game.pick(item);
  }
  assert.deepEqual(lengths, ORDER_LENGTHS);
});

test("秋は、順番を間違えても、同じ回を新しい注文でやり直せる", () => {
  const game = new Market(seeded());
  game.ready();
  assert.equal(game.pick((game.order[0] + 1) % 4), "wrong");
  assert.deepEqual([game.round, game.basket, game.memorizing], [0, [], true]);
});

test("冬は、どの始まり方でも、まだ全部はついておらず、5回までのふれ方で全部ともる", () => {
  const random = seeded(7);
  for (let n = 0; n < 30; n++) {
    const start = new Lanterns(random).lit;
    assert.ok(start.includes(false));
    const solvable = Array.from({ length: 32 }, (_, mask) => {
      const game = new Lanterns(random);
      game.lit = [...start];
      for (let i = 0; i < 5; i++) if (mask & (1 << i)) game.press(i);
      return game.done;
    });
    assert.ok(solvable.includes(true));
  }
});
