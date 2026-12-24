import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE, GOAL, seatsOf, SIZES } from "../src/area-sizes.ts";
import * as AREAS from "../src/areas/index.js";
import { PASSAGE_LENGTH } from "../src/layout.ts";
import { BRIDGE, courseOf, LANDINGS } from "../src/river.ts";
import { createWorld } from "../src/world.ts";

const widened = (...ids) => ({ ...BASE, ...Object.fromEntries(ids.map((id) => [id, GOAL[id]])) });
/** 町を1つずつ広げていく途中に出る並び。里は森より後に広げる。 */
const ORDERS = [[], ["forest"], ["forest", "village"]].flatMap((west) => [[], ["field"]].flatMap((north) =>
  [[], ["beach"]].flatMap((south) => [[], ["festival"]].map((east) => [...west, ...north, ...south, ...east]))));
const outside = (p, { x, z, half }) => Math.hypot(Math.max(0, Math.abs(p.x - x) - half), Math.max(0, Math.abs(p.z - z) - half));

test("2.5までの広さでは、川の曲がり角が、町を広げる前と同じ所にある", () => {
  const { points } = courseOf(BASE);
  const before = [
    [-56, -236, 4.6], [-56, -222, 4.2], [-54.5, -196, 4], [-53, -170, 4], [-45, -143, 4], [-40, -114, 4.4], [-52, -88, 4.6],
    [-68, -66, 4.4], [-70.5, -34, 4.4], [-70, 1, 4.4], [-70, 36, 4.8], [-63, 74, 5], [-46, 100, 5.2], [-39, 118, 5.4], [-39, 134, 7],
  ];
  assert.equal(points.length, (before.length - 1) * 12 + 1);
  before.forEach(([x, z, half], i) => {
    const p = points[i * 12];
    assert.ok(Math.abs(p.x - x) + Math.abs(p.z - z) + Math.abs(p.half - half) < 1e-9, `${i}番目`);
  });
});

test("2.5までの広さでは、船着き場と橋が、町を広げる前と同じ所にある", { skip: SIZES !== BASE }, () => {
  const round = (v) => Math.round(v * 100) / 100;
  assert.deepEqual(LANDINGS.map(({ id, from, to }) => [id, from.x, from.z, round(to.x), round(to.z)]), [
    ["mountain", -45, -190, -51.7, -189.87],
    ["field", -30, -112, -37.11, -113.05],
    ["village", -80, -60, -72.61, -59.16],
    ["bridge", -60, 11, -67.07, 10.8],
    ["beach", -30, 112, -36.13, 113.4],
  ]);
  assert.deepEqual([BRIDGE.x, BRIDGE.z], [-70, 1]);
});

test("町の中心と広さの表は、世界に置いた町と同じになる", () => {
  const seats = seatsOf(SIZES);
  for (const { id, center, half } of createWorld(Object.values(AREAS)).areas) {
    assert.deepEqual({ x: center.x, z: center.z, half }, seats[id], id);
  }
});

for (const wide of ORDERS) {
  test(`${wide.join("、") || "どの町も広げない"}: 川は町に入らず、町どうしも離れていて、舟が曲がりきれる`, () => {
    const sizes = widened(...wide);
    const seats = Object.entries(seatsOf(sizes));
    const { points } = courseOf(sizes);
    for (const [id, seat] of seats) {
      const gap = Math.min(...points.map((p) => outside(p, seat) - p.half));
      assert.ok(gap > 0.9, `${id}の岸まで${gap}`);
      for (const [other, { x, z, half }] of seats) {
        if (other === id) continue;
        const apart = Math.hypot(Math.max(0, Math.abs(x - seat.x) - half - seat.half), Math.max(0, Math.abs(z - seat.z) - half - seat.half));
        assert.ok(apart >= PASSAGE_LENGTH - 1e-9, `${id}と${other}の間が${apart}`);
      }
    }
    points.slice(1, -1).forEach((b, i) => {
      const [a, c] = [points[i], points[i + 2]];
      const [before, after] = [Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(c.x - b.x, c.z - b.z)];
      const turn = Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z);
      const radius = (before + after) / 2 / Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
      assert.ok(radius > b.half * 2, `(${b.x.toFixed()}, ${b.z.toFixed()})で、曲がりの半径が${radius.toFixed(1)}`);
      assert.ok(Math.max(before, after) < 4);
    });
  });
}
