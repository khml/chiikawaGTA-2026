import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceToLine, PARKING_OFFSET, ROAD_WIDTH } from "../../layout.ts";
import { BODY_RADIUS, resolvePosition } from "../../movement.ts";
import { missionSpots } from "../../scenery.ts";
import { carCircles } from "../../vehicle.ts";
import { VILLAGER_RADIUS } from "../../villagers.ts";
import { heart, village } from "./area.ts";
import {
  BAKE_SPOT, FARM_HALF, FARMER_START, farmSolids, GARDEN, GRIND_SPOT, LANDMARKS, OLD_HALF, OVEN, parkingOf, PATCHES, TEA,
} from "./farm-plan.ts";

const plants = village.plants.filter(({ fence }) => !fence);
const solids = [...farmSolids, ...plants.map(({ x, z, solid }) => ({ x, z, r: solid }))];
const added = village.roads.slice(heart.roads.length);
const spots = [...missionSpots(heart.missions), FARMER_START, BAKE_SPOT, GRIND_SPOT, ...PATCHES];
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) - (a.r ?? 0) - (b.r ?? 0);
const reach = ({ x, z }) => (x ** 4 + z ** 4) ** 0.25;
/** 囲いの茂みの内側の端。 */
const INSIDE = FARM_HALF - 4;
const where = ({ x, z }) => `(${x.toFixed(1)}, ${z.toFixed(1)})`;
const same = (actual, expected) => assert.deepEqual(actual.map(({ x, z }) => [x, z].map((v) => Number(v.toFixed(1)))), expected);

test("家、水車小屋、住人、依頼の場所、駐車場所は、60m四方だったときと同じ所にある", () => {
  assert.equal(village.half, FARM_HALF);
  const homes = village.landmarks.filter(({ kind }) => ["mill", "house"].includes(kind));
  same(homes.slice(0, 5), [[-2.3, -3], [-10, 23], [16, 22], [-13, -20], [15, -21]]);
  same(village.residents.slice(0, 2), [[2.4, -2.2], [21.5, 22.3]]);
  same(missionSpots(village.missions), [[1.5, 4], [0.3, 19.3], [7.1, -14.4], [14, 18], [-4, 4.2], [-7, 4.2], [0, 4], [9, -1.8], [10.5, 4.2], [-12, 6]]);
  same(village.parking.slice(0, 2), [[-3.9, 15.4], [20.8, 3.5]]);
});

test("固い物は、道、摘む所、石がまの前、粉をひく所、依頼の場所をふさがない", () => {
  for (const o of solids) {
    assert.ok(village.roadGap(o) > o.r + 0.2, `道 ${where(o)}`);
    for (const spot of spots) assert.ok(gap(o, spot) > BODY_RADIUS, `${where(o)} ${where(spot)}`);
  }
});

test("足す道は、前からある置物と依頼の場所にかからない", () => {
  for (const { from, to, points } of added) {
    for (const p of points) {
      for (const mark of heart.landmarks) assert.ok(gap(mark, p) > ROAD_WIDTH / 2, `${from}-${to} ${mark.kind}`);
      for (const spot of missionSpots(heart.missions)) assert.ok(gap(spot, p) > 1.5, `${from}-${to} ${where(spot)}`);
    }
  }
});

test("住人の散歩道と駐車場所は、固い物にふさがれない", () => {
  for (const { points } of village.circuits) for (const o of solids) assert.ok(distanceToLine(o, points) > o.r + VILLAGER_RADIUS, where(o));
  for (const spot of parkingOf(village)) assert.ok(Math.abs(village.distanceToRoad(spot) - PARKING_OFFSET) < 0.25, where(spot));
  for (const car of village.parking.flatMap(carCircles)) for (const o of solids) assert.ok(gap(o, car) > 0.2, where(o));
});

test("外側に足す物は、囲いの茂みの内側にある。摘む所は、花畑と茶畑の中にある", () => {
  for (const o of [...LANDMARKS, ...plants]) assert.ok(reach(o) < INSIDE, where(o));
  for (const { crop, x, z } of PATCHES) {
    const { minX, maxX, minZ, maxZ } = crop === "flower" ? GARDEN : TEA;
    assert.ok(x > minX && x < maxX && z > minZ && z < maxZ, where({ x, z }));
  }
});

test("外側は、どこに立っても14m以内に何かがある", () => {
  for (let x = -INSIDE; x <= INSIDE; x += 2) {
    for (let z = -INSIDE; z <= INSIDE; z += 2) {
      if (Math.max(Math.abs(x), Math.abs(z)) < OLD_HALF || reach({ x, z }) > INSIDE) continue;
      const nearest = Math.min(...solids.map((o) => gap(o, { x, z })));
      assert.ok(nearest <= 14, `(${x}, ${z}) ${nearest.toFixed(1)}m`);
    }
  }
});

test("石がまは水車小屋のとなりにあり、前に立って使える", () => {
  const mill = village.landmarks.find(({ kind }) => kind === "mill");
  assert.ok(gap({ ...OVEN }, mill) < 5);
  for (const spot of [BAKE_SPOT, GRIND_SPOT]) {
    const free = resolvePosition(spot, village.solids, [{ minX: -FARM_HALF, maxX: FARM_HALF, minZ: -FARM_HALF, maxZ: FARM_HALF }], BODY_RADIUS);
    assert.ok(gap(free, spot) < 1e-9, where(spot));
  }
});
