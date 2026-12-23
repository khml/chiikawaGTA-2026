import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { ashore, boatCircles, createBoat, mooring } from "../src/boat.ts";
import { Bus } from "../src/bus.ts";
import { banksNear, ferryRoute, standOf } from "../src/ferry.ts";
import { resolvePosition } from "../src/movement.ts";
import { BRIDGE_PILLARS, gapToRiver, LANDINGS } from "../src/river.ts";
import { createWorld } from "../src/world.js";

const DT = 1 / 30;
const { line, stops, landingOf } = ferryRoute(LANDINGS);
const start = (at = 0) => new Bus(line, stops, at);
const roadFor = (ferry, things = []) => ({ cars: [], things, get walls() { return banksNear(ferry.pose()); } });
const dry = (circles) => circles.filter((c) => gapToRiver(c) > -c.r + 0.02);

test("渡し船は、山のふもとから海辺まで下り、同じ船着き場に止まりながら戻る", () => {
  const ferry = start();
  const seen = [];
  for (let t = 0; t < 420 && seen.length < stops.length; t += DT) if (ferry.update(DT, roadFor(ferry)) === "arrived") seen.push(LANDINGS[landingOf[ferry.at]].id);
  assert.deepEqual(seen, ["field", "village", "bridge", "beach", "bridge", "village", "field", "mountain"]);
});

test("通り道のどこでも、船は水の上にあり、橋の柱と、つないだ舟に触れない", () => {
  const ferry = start();
  const still = [...BRIDGE_PILLARS, ...LANDINGS.flatMap((landing) => {
    const { x, z, heading } = mooring(landing);
    return boatCircles(createBoat({ x, z }, heading));
  })];
  for (let d = 0; d < line.length; d += 0.5) {
    const circles = ferry.circles(ferry.pose(d));
    assert.deepEqual(dry(circles), [], `${d}m`);
    for (const c of circles) for (const o of still) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > c.r + o.r, `${d}m で触れる`);
  }
});

for (const [name, offset] of [["真ん中", 0], ["左寄り", 1], ["右寄り", -1]]) {
  test(`利用者の舟が前の${name}に止まっていても、触れずに、また進み出す`, () => {
    for (const stop of [0, 1, 2, 3, 5, 6]) {
      const ferry = start(stop);
      const ahead = ferry.pose(ferry.distance + 20);
      const at = { x: ahead.x + Math.cos(ahead.heading) * offset, z: ahead.z - Math.sin(ahead.heading) * offset };
      const things = boatCircles(createBoat(at, ahead.heading + 0.6));
      let arrived = false;
      for (let t = 0; t < 120 && !arrived; t += DT) {
        arrived = ferry.update(DT, roadFor(ferry, things)) === "arrived";
        assert.deepEqual(dry(ferry.circles()), [], "岸に乗り上げた");
        for (const c of ferry.circles()) for (const o of things) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > c.r + o.r - 0.05, `${stops[stop].id}の先で舟に触れた`);
      }
      assert.ok(arrived, `${stops[stop].id}の先で動けない`);
    }
  });
}

test("のりばは、舟を借りる桟橋の口から離れた歩ける所にあり、降りる4人も物の中に立たない", () => {
  const world = createWorld(Object.values(AREAS));
  const obstacles = world.areas.flatMap((area) => area.obstacles);
  for (const landing of world.landings) {
    const stand = standOf(landing);
    assert.ok(Math.hypot(stand.x - landing.from.x, stand.z - landing.from.z) > 4.5);
    const q = resolvePosition(stand, obstacles, world.bounds);
    assert.ok(Math.hypot(q.x - stand.x, q.z - stand.z) < 0.01, landing.id);
    assert.equal(ashore(landing, 4, [...obstacles, { ...stand.sign, r: 0.22 }], world.bounds).length, 4);
  }
});
