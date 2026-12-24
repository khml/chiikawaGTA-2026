import assert from "node:assert/strict";
import { test } from "node:test";
import { createCircuits, createNetwork, distanceToLine, ROAD_WIDTH } from "../../layout.ts";
import { BODY_RADIUS, resolvePosition, square } from "../../movement.ts";
import { missionSpots } from "../../scenery.ts";
import { VILLAGER_RADIUS } from "../../villagers.ts";
import { shoreAt } from "./area.ts";
import {
  bulgeAt, coastAt, coastWalls, ORDER, PARKING, POOLS, ROAD_LINKS, ROAD_NODES, ROCKS, SEAT_RADIUS, SEATS,
  STALL, standSpotOf, STROLLS, TIP, TRAIL, WIDE_HALF,
} from "./cape.ts";
import { beach } from "./index.js";

const walls = coastWalls(shoreAt);
const seats = SEATS.map((seat) => ({ ...seat, r: SEAT_RADIUS }));
const added = [...ROCKS, STALL, ...seats];
const obstacles = [...beach.solids, ...walls, ...added];
const bounds = [square(WIDE_HALF)];

const nodes = Object.fromEntries(Object.values(beach.nodes).map(({ id, x, z }) => [id, [x, z]]));
const coastRoad = createNetwork({ ...nodes, ...ROAD_NODES }, ROAD_LINKS);
const roads = [...beach.roads, ...coastRoad.roads];
const strolls = createCircuits(STROLLS);

/** 点の列を順にたどって歩き、各点に着けたかを返す。 */
function walks(points) {
  let p = points[0];
  return points.slice(1).every((goal) => {
    for (let i = 0; i < 2000 && Math.hypot(goal.x - p.x, goal.z - p.z) > 0.05; i++) {
      const d = Math.hypot(goal.x - p.x, goal.z - p.z);
      p = resolvePosition({ x: p.x + ((goal.x - p.x) / d) * 0.05, z: p.z + ((goal.z - p.z) / d) * 0.05 }, obstacles, bounds, BODY_RADIUS);
    }
    return Math.hypot(goal.x - p.x, goal.z - p.z) <= 0.05;
  });
}

test("岬は、いまの60m四方の波打ち際を変えない", () => {
  for (let x = -30; x <= 30; x += 0.5) assert.equal(coastAt(shoreAt, x), shoreAt(x), `${x}`);
});

test("岬は、とうだいより西で、20m以上南へ張り出し、町の端には届かない", () => {
  assert.ok(Math.max(...Array.from({ length: 60 }, (_, i) => bulgeAt(-60 + i * 0.5))) > 20);
  for (let x = -WIDE_HALF; x <= WIDE_HALF; x += 0.5) assert.ok(coastAt(shoreAt, x) < WIDE_HALF - 5, `${x}`);
});

test("いまの道の端から、岬の先まで歩ける", () => {
  const { southwest } = beach.nodes;
  assert.ok(walks([southwest, TRAIL[0], ...TRAIL.slice(1)]));
});

test("広げた所のどこから南へ歩いても、海へは出ない", () => {
  for (let x = -55; x <= 55; x += 0.5) {
    if (Math.abs(x) < 31) continue;
    let p = { x, z: coastAt(shoreAt, x) - 4 };
    for (let i = 0; i < 400; i++) p = resolvePosition({ x: p.x, z: p.z + 0.05 }, [...walls, ...ROCKS], bounds, BODY_RADIUS);
    assert.ok(p.z < coastAt(shoreAt, p.x) + 0.6, `x=${x} → ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  }
});

test("海沿いの道は、どの新しい分かれ目にも2本以上つながる", () => {
  for (const id of Object.keys(ROAD_NODES)) {
    assert.ok(ROAD_LINKS.filter(([from, to]) => from === id || to === id).length >= 2, id);
  }
});

test("新しい固い物は、道、依頼の場所、住人の散歩道をふさがない", () => {
  for (const o of added) {
    const label = JSON.stringify(o);
    for (const { points } of roads) assert.ok(distanceToLine(o, points) > o.r + ROAD_WIDTH / 2, `道 ${label}`);
    for (const { points } of [...beach.circuits, ...strolls]) assert.ok(distanceToLine(o, points) > o.r + VILLAGER_RADIUS, `散歩道 ${label}`);
    for (const spot of missionSpots(beach.missions)) assert.ok(Math.hypot(spot.x - o.x, spot.z - o.z) > o.r + 0.6, `依頼 ${label}`);
    for (const mark of beach.landmarks) assert.ok(Math.hypot(mark.x - o.x, mark.z - o.z) > o.r + mark.r, `名所 ${label}`);
  }
});

test("海沿いの道と新しい散歩道は、いまある名所と潮だまりを通らない", () => {
  for (const o of [...beach.landmarks, ...ROCKS, ...POOLS]) {
    for (const { points } of coastRoad.roads) assert.ok(distanceToLine(o, points) > o.r + ROAD_WIDTH / 2, JSON.stringify(o));
  }
  for (const { points } of strolls) {
    for (const p of points) assert.ok(coastRoad.roadGap(p) > VILLAGER_RADIUS && p.z < coastAt(shoreAt, p.x) - 1, JSON.stringify(p));
    for (const pool of POOLS) assert.ok(distanceToLine(pool, points) > pool.r, JSON.stringify(pool));
  }
});

test("潮だまりは陸にあって岩と重ならず、そばまで歩いて行ける", () => {
  for (const pool of POOLS) {
    assert.ok(pool.z + pool.r < coastAt(shoreAt, pool.x) - 1, JSON.stringify(pool));
    for (const rock of ROCKS) assert.ok(Math.hypot(rock.x - pool.x, rock.z - pool.z) > rock.r + pool.r, JSON.stringify(pool));
    const from = TRAIL.reduce((a, b) => (Math.hypot(a.x - pool.x, a.z - pool.z) < Math.hypot(b.x - pool.x, b.z - pool.z) ? a : b));
    const d = Math.hypot(from.x - pool.x, from.z - pool.z);
    const edge = { x: pool.x + ((from.x - pool.x) / d) * (pool.r + 0.5), z: pool.z + ((from.z - pool.z) / d) * (pool.r + 0.5) };
    assert.ok(walks([from, edge]), JSON.stringify(pool));
  }
});

test("注文する所、いす、立つ所は陸にあって、何にもふさがれない", () => {
  for (const p of [ORDER, ...SEATS.map(standSpotOf)]) {
    const free = resolvePosition(p, obstacles, bounds, BODY_RADIUS);
    assert.ok(Math.hypot(free.x - p.x, free.z - p.z) < 1e-9, JSON.stringify(p));
  }
  for (const seat of SEATS) assert.ok(seat.z < shoreAt(seat.x) - 1.5, JSON.stringify(seat));
});

test("駐車場所は海沿いの道の海側にあり、固い物と重ならない", () => {
  for (const [from, to, t, left] of PARKING) {
    const spot = coastRoad.roadside(from, to, t, left);
    assert.ok(spot.z > coastRoad.roadside(from, to, t).z, `${from}-${to}`);
    for (const o of obstacles) if ("r" in o) assert.ok(Math.hypot(o.x - spot.x, o.z - spot.z) > o.r + 1, JSON.stringify(o));
    assert.ok(Math.hypot(TIP.x - spot.x, TIP.z - spot.z) > 2);
  }
});
