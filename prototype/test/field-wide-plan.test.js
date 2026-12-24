import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldArea } from "../src/areas/field/area.ts";
import { KEEP_CLEAR, MAZE, OUTER_SPOTS, PEN, PEN_GATE, penSolids, penThings, TRAILS, WIDE_HALF, WIDE_LOOPS, WIDE_PARKING } from "../src/areas/field/wide-plan.ts";
import { createCircuits, distanceToLine, HALF_SIZE, ROAD_WIDTH } from "../src/layout.ts";
import { BODY_RADIUS, resolvePosition, square } from "../src/movement.ts";
import { hedge, missionSpots } from "../src/scenery.ts";
import { VILLAGER_RADIUS } from "../src/villagers.ts";

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const solids = [...penSolids(), ...penThings(), ...MAZE.walls, ...OUTER_SPOTS];
const rectOf = (o) => ("r" in o ? { minX: o.x - o.r, maxX: o.x + o.r, minZ: o.z - o.r, maxZ: o.z + o.r } : o);
const overlaps = (a, b) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
const corners = ({ minX, maxX, minZ, maxZ }) => [[minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ]].map(([x, z]) => ({ x, z }));
const bushes = hedge(WIDE_HALF).map(({ x, z, solid }) => ({ x, z, r: solid }));
const circuits = createCircuits(WIDE_LOOPS);
const clearOf = (p, r, list) => gap(p, resolvePosition(p, list, [square(WIDE_HALF)], r)) < 1e-6;

test("新しい固い物は、いまの60m四方の道、依頼の場所、駐車場所、置物をふさがない", () => {
  const spots = [...missionSpots(fieldArea.missions), ...fieldArea.parking, ...fieldArea.quests.map(({ start }) => start),
    ...fieldArea.residents, fieldArea.doorstep, fieldArea.errand.start];
  for (const p of spots) assert.ok(clearOf(p, 1, solids), JSON.stringify(p));
  for (const solid of solids.map(rectOf)) {
    for (const p of corners(solid)) {
      assert.ok(fieldArea.roadGap(p) > 1, `道 ${JSON.stringify(p)}`);
      assert.ok(fieldArea.circuits.every(({ points }) => distanceToLine(p, points) > 1), `散歩道 ${JSON.stringify(p)}`);
      assert.ok(fieldArea.landmarks.every((o) => gap(o, p) > o.r + 1), `置物 ${JSON.stringify(p)}`);
    }
  }
});

test("牧場は道に重ならないので、動物は道に出ない", () => {
  for (let x = PEN.minX; x <= PEN.maxX; x += 0.5) {
    for (let z = PEN.minZ; z <= PEN.maxZ; z += 0.5) assert.ok(fieldArea.roadGap({ x, z }) > 2);
  }
});

test("牧場と迷路は、いまの60m四方の草むらや木に重ならない外寄りにあり、外周の茂みの内側に収まる", () => {
  for (const rect of [PEN, MAZE.rect]) {
    for (const p of corners(rect)) {
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF_SIZE - 5);
      assert.ok(clearOf(p, BODY_RADIUS, bushes), JSON.stringify(p));
    }
  }
});

test("牧場と迷路と駐車場所は、北の山と南の草原への通路、西の船着き場への道をふさがない", () => {
  const placed = [...solids.map(rectOf), ...WIDE_PARKING.map((p) => rectOf({ ...p, r: 1.6 }))];
  for (const keep of KEEP_CLEAR) {
    for (const o of placed) assert.ok(!overlaps(keep, o), `${keep.name} ${JSON.stringify(o)}`);
  }
});

test("柵の出入り口は、子は通れて、車は通れない", () => {
  assert.ok(PEN_GATE > BODY_RADIUS * 2 + 0.5);
  assert.ok(PEN_GATE < 1.7);
  const middle = (PEN.minZ + PEN.maxZ) / 2;
  for (let x = PEN.minX - 2; x <= PEN.minX + 2; x += 0.2) assert.ok(clearOf({ x, z: middle }, BODY_RADIUS, penSolids()));
});

test("新しい散歩道と小道は、固い物と茂みに当たらず歩ける", () => {
  for (const { points } of circuits) {
    for (const p of points) assert.ok(clearOf(p, VILLAGER_RADIUS, [...solids, ...bushes]), JSON.stringify(p));
  }
  for (const line of TRAILS) {
    line.slice(1).forEach((b, i) => {
      for (let t = 0; t <= 1; t += 0.05) {
        const p = { x: line[i].x + (b.x - line[i].x) * t, z: line[i].z + (b.z - line[i].z) * t };
        assert.ok(clearOf(p, BODY_RADIUS, solids), JSON.stringify(p));
      }
    });
  }
});

test("駐車場所は、道と固い物と散歩道を避けて、車が置ける", () => {
  for (const p of WIDE_PARKING) {
    assert.ok(clearOf(p, 1.6, [...solids, ...bushes]), JSON.stringify(p));
    assert.ok(fieldArea.roadGap(p) > ROAD_WIDTH / 2 - 1);
    assert.ok(circuits.every(({ points }) => distanceToLine(p, points) > 1.6));
  }
});
