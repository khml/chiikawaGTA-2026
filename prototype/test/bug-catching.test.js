import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { BUG_LIMIT, Bugs, bugSpots, FLEE_SECONDS, NET_REACH, SCARE_DISTANCE } from "../src/bug-catching.ts";
import { distanceToLine, ROAD_WIDTH } from "../src/layout.js";
import { BODY_RADIUS } from "../src/movement.ts";
import { createWorld } from "../src/world.js";

const { areas } = createWorld(Object.values(AREAS));
const bugAreas = areas.filter(({ id }) => BUG_LIMIT[id]);

const seeded = () => {
  let n = 1;
  return () => (n = (n * 48271) % 2147483647) / 2147483647;
};
/** 草木のそばの1か所へ歩いて行ける所に立ち、虫が1匹出るまで待つ。 */
function meet(area = bugAreas[0]) {
  const bugs = new Bugs(seeded());
  const spot = bugSpots(area)[0];
  const now = { area, night: 0, player: { x: spot.x + 6, z: spot.z }, running: false, movers: [], found: new Set() };
  bugs.update(0.1, now);
  return { bugs, now, bug: bugs.bugs[0] };
}

test("虫は、車道と住人の散歩道と通れない物を避けた、草木のそばに出る", () => {
  for (const area of bugAreas) {
    const spots = bugSpots(area);
    assert.ok(spots.length >= 5, area.id);
    for (const p of spots) {
      assert.ok(area.distanceToRoad(p) > ROAD_WIDTH / 2, area.id);
      assert.ok(area.circuits.every(({ points }) => distanceToLine(p, points) > 1), area.id);
      assert.ok(area.plants.some((plant) => Math.hypot(plant.x - p.x, plant.z - p.z) <= plant.solid + NET_REACH - BODY_RADIUS), area.id);
    }
  }
});

test("町の車や住人がいる所には出ない", () => {
  const [area] = bugAreas;
  const bugs = new Bugs(seeded());
  const movers = bugSpots(area).map(({ x, z }) => ({ x, z, r: 0.3 }));
  bugs.update(1, { area, night: 0, player: { x: 0, z: 0 }, running: false, movers, found: new Set() });
  assert.equal(bugs.bugs.length, 0);
});

test("同時に出る数は、大きな森では1匹まで", () => {
  assert.equal(BUG_LIMIT.forest, 1);
  for (const area of bugAreas) {
    const { bugs, now } = meet(area);
    for (let i = 0; i < 100; i++) bugs.update(0.5, now);
    assert.ok(bugs.bugs.length >= 1 && bugs.bugs.length <= BUG_LIMIT[area.id], area.id);
  }
});

test("歩いて近づくと逃げず、網が届く", () => {
  const { bugs, now, bug } = meet();
  assert.equal(bugs.inReach(now.player), null);
  const player = { x: bug.x + NET_REACH - 0.1, z: bug.z };
  assert.equal(bugs.update(0.1, { ...now, player }), null);
  assert.equal(bugs.inReach(player), bug);
});

test("走って近づくと逃げて、網は届かず、少したつと消える", () => {
  const { bugs, now, bug } = meet();
  const player = { x: bug.x + SCARE_DISTANCE - 0.1, z: bug.z };
  assert.equal(bugs.update(0.1, { ...now, player, running: true }), "fled");
  assert.equal(bugs.inReach({ x: bug.x, z: bug.z }), null);
  bugs.update(FLEE_SECONDS, { ...now, player });
  assert.ok(!bugs.bugs.includes(bug));
});

test("時間が変わると、その時間にいない虫は消える", () => {
  const { bugs, now, bug } = meet();
  bugs.update(0.1, { ...now, night: 1 });
  assert.ok(!bugs.bugs.includes(bug) || bug.id === "watage");
});

test("草木の無いエリアへ移ると、虫は消える", () => {
  const { bugs, now } = meet();
  bugs.update(0.1, { ...now, area: areas.find(({ id }) => id === "beach") });
  assert.equal(bugs.bugs.length, 0);
});
