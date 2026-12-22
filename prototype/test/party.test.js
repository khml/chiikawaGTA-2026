import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld } from "../src/world.js";
import { meadow as area } from "../src/areas/meadow/index.js";
import { HALF_SIZE, ROAD_WIDTH } from "../src/layout.js";
import { resolvePosition } from "../src/movement.js";
import { chooseOrder, Stroll } from "../src/party.js";
import { isOpenPath } from "../src/scenery.js";

const { areas: [meadow] } = createWorld([area]);
const { distanceToRoad, obstacles: OBSTACLES } = meadow;

const slots = [{ x: -1, z: 0 }, { x: 1, z: 0 }, { x: -2, z: 0 }];

test("仲間は、それぞれ近い位置に割り当てられる", () => {
  const order = chooseOrder([{ x: 1, z: 1 }, { x: -2, z: 1 }, { x: -1, z: 1 }], slots);
  assert.deepEqual(order, [1, 2, 0]);
});

test("差がわずかなら、今の割り当てを変えない", () => {
  const current = [1, 0, 2];
  assert.equal(chooseOrder([{ x: -0.05, z: 1 }, { x: 0.05, z: 1 }, { x: -2, z: 1 }], slots, current), current);
});

const mood = { rest: 3, run: 0.5, hop: 0.2 };

function walkAlone(seed, minutes) {
  // 種を決めた乱数で、毎回同じ動きを試す
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const canWalk = (from, to) => isOpenPath(meadow, from, to, OBSTACLES);
  const stroll = new Stroll(mood, random);
  const start = { x: 0, z: 0 };
  const log = { farthest: 0, resting: 0, roadRest: 0, places: new Set() };
  let p = start;
  for (let i = 0; i < minutes * 60 * 30; i++) {
    const { direction, run } = stroll.update(1 / 30, p, canWalk);
    const speed = run ? 2.4 : 0.9;
    p = resolvePosition({ x: p.x + direction.x * speed / 30, z: p.z + direction.z * speed / 30 }, OBSTACLES, HALF_SIZE);
    log.farthest = Math.max(log.farthest, Math.hypot(p.x, p.z));
    if (!stroll.goal) {
      log.resting++;
      if (distanceToRoad(p) < ROAD_WIDTH / 2) log.roadRest++;
    }
    log.places.add(`${Math.round(p.x / 4)},${Math.round(p.z / 4)}`);
  }
  return { ...log, total: minutes * 60 * 30 };
}

test("自由行動の仲間は、休みながら町のあちこちを歩き回る", () => {
  for (const seed of [1, 7, 42]) {
    const log = walkAlone(seed, 10);
    assert.ok(log.places.size > 15 && log.farthest > 10, `${log.places.size}か所 ${log.farthest}`);
    assert.ok(log.resting > log.total * 0.1 && log.resting < log.total * 0.8, `休み${log.resting / log.total}`);
  }
});

test("自由行動の仲間は、道の真ん中では休まない", () => {
  for (const seed of [1, 7, 42]) assert.equal(walkAlone(seed, 10).roadRest, 0);
});

test("行く手をふさがれ続けたら、別の行き先を選ぶ", () => {
  const stroll = new Stroll({ rest: 0, run: 0, hop: 0 }, () => 0.3);
  const goals = new Set();
  for (let i = 0; i < 300; i++) {
    stroll.update(1 / 30, { x: 0, z: 0 }, () => true);
    if (stroll.goal) goals.add(stroll.goal);
  }
  assert.ok(goals.size > 2);
});
