import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { GARAGE } from "../src/features/garage.js";
import { distanceToLine, ROAD_WIDTH } from "../src/layout.ts";
import { BODY_RADIUS } from "../src/movement.ts";
import { CAR_RADIUS, carCircles } from "../src/vehicle.ts";
import { residentsIn, VILLAGER_RADIUS } from "../src/villagers.ts";
import { createWorld } from "../src/world.ts";

const meadow = createWorld(Object.values(AREAS)).areas.find((area) => area.id === "meadow");
const gapTo = (p, o) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r : Math.hypot(
  Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));
// 車を映す所と、建物の壁
const footprint = [{ x: GARAGE.x, z: GARAGE.z, r: 1.6 }, ...GARAGE.solids];

test("ガレージは道のそばにあって、道と通路をふさがない", () => {
  for (const spot of footprint) assert.ok(meadow.distanceToRoad(spot) - spot.r > ROAD_WIDTH / 2, JSON.stringify(spot));
  assert.ok(meadow.distanceToRoad(GARAGE) < 8);
});

test("ガレージは、置物や草木、停めてある車と重ならない", () => {
  for (const spot of footprint) {
    for (const o of meadow.obstacles) assert.ok(gapTo(spot, o) > spot.r, JSON.stringify({ spot, o }));
    for (const c of meadow.parking.flatMap(carCircles)) assert.ok(gapTo(spot, c) > spot.r);
  }
});

test("ガレージは、住人の通り道と持ち場をふさがない", () => {
  for (const spot of footprint) {
    for (const { points } of meadow.circuits) assert.ok(distanceToLine(spot, points) > spot.r + VILLAGER_RADIUS, JSON.stringify(spot));
    for (const resident of residentsIn(meadow)) assert.ok(gapTo(spot, { ...resident, r: resident.reach ?? 1 }) > spot.r);
  }
});

test("ガレージは、依頼の場所、お店、掲示板をふさがない", () => {
  const spots = [
    ...meadow.missions.flatMap(({ start, stages }) => [{ ...start, radius: CAR_RADIUS },
      ...stages.flatMap((s) => s.targets.map((t) => ({ ...t, radius: s.onFoot ? BODY_RADIUS : CAR_RADIUS })))]),
    ...[meadow.shop, meadow.notice, meadow.doorstep].map((p) => ({ ...p, radius: CAR_RADIUS })),
  ];
  for (const o of footprint) {
    for (const p of spots) assert.ok(gapTo(p, o) > p.radius, JSON.stringify({ p, o }));
  }
});
