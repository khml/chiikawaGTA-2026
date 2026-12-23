import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld } from "../src/world.js";
import { meadow as area } from "../src/areas/meadow/index.js";
import { distanceToLine, HALF_SIZE, ROAD_WIDTH } from "../src/layout.js";
import { resolvePosition } from "../src/movement.ts";
import { CAR_RADIUS, carCircles } from "../src/vehicle.ts";

const { areas: [meadow] } = createWorld([area]);
const { circuits: CIRCUITS, distanceToRoad, landmarks: LANDMARKS, half: HALF, obstacles: OBSTACLES, parking: PARKING, plants: PLANTS, roads: ROADS } = meadow;

const gapTo = (p, o) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r : Math.hypot(
  Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

test("道の上には、何も置かれていない", () => {
  for (const { from, to, points } of ROADS) {
    for (const p of points) {
      for (const o of OBSTACLES) assert.ok(gapTo(p, o) > ROAD_WIDTH / 2, `${from}-${to} ${JSON.stringify(o)}`);
    }
  }
});

test("散歩道は、道路や置物から離れている", () => {
  CIRCUITS.forEach(({ points }, i) => {
    for (const p of points) {
      assert.ok(distanceToRoad(p) > ROAD_WIDTH / 2 + 0.36, `散歩道${i} 道路 (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
      for (const o of OBSTACLES) assert.ok(gapTo(p, o) > 0.36, `散歩道${i} ${JSON.stringify(o)}`);
    }
  });
});

test("停めてある車は、道にはみ出さず、置物や散歩道にも重ならない", () => {
  PARKING.flatMap(carCircles).forEach((c, i) => {
    assert.ok(distanceToRoad(c) > ROAD_WIDTH / 2 + CAR_RADIUS, `車${i >> 1} 道路`);
    for (const o of OBSTACLES) assert.ok(gapTo(c, o) > CAR_RADIUS, `車${i >> 1} ${JSON.stringify(o)}`);
    CIRCUITS.forEach(({ points }, k) => assert.ok(distanceToLine(c, points) > CAR_RADIUS + 0.36, `車${i >> 1} 散歩道${k}`));
  });
});

test("名所どうしは重ならない", () => {
  LANDMARKS.forEach((a, i) => LANDMARKS.slice(i + 1).forEach((b) =>
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r, `${a.kind} ${b.kind}`)));
});

test("木や茂みが、草原に十分に生えている", () => {
  const count = (kind) => PLANTS.filter((p) => p.kind === kind).length;
  assert.ok(count("tree") >= 20 && count("bush") >= 80, `木${count("tree")} 茂み${count("bush")}`);
});

test("町を囲む茂みに、外へ抜けられるすき間がない", () => {
  for (let i = 0; i < 720; i++) {
    const a = (i / 720) * Math.PI * 2;
    let p = { x: Math.cos(a) * (HALF - 6), z: Math.sin(a) * (HALF - 6) };
    for (let k = 0; k < 300; k++) {
      p = resolvePosition({ x: p.x + Math.cos(a) * 0.05, z: p.z + Math.sin(a) * 0.05 }, OBSTACLES, HALF);
    }
    assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < HALF - 1.5, `角度${i / 2}`);
  }
});
