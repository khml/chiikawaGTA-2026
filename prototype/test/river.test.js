import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { BRIDGE, BRIDGE_TERRAIN, gapToRiver, keepAfloat, LANDINGS, nearBridge, onRiver, RIVER } from "../src/river.ts";
import { CAR_CLIMB } from "../src/terrain.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const beach = world.areas.find(({ id }) => id === "beach");
const outside = (p, { minX, maxX, minZ, maxZ }) => Math.hypot(Math.max(0, minX - p.x, p.x - maxX), Math.max(0, minZ - p.z, p.z - maxZ));

test("川は、山のふもとから海の中まで、舟の通れる広さで途切れずに続く", () => {
  const [first, last] = [RIVER.points[0], RIVER.points.at(-1)];
  assert.ok(first.z < -200);
  assert.ok(last.z - beach.center.z > beach.sea.shoreAt(last.x - beach.center.x));
  for (const [i, p] of RIVER.points.entries()) {
    assert.ok(p.half >= 3.9, `${i}番目の幅が${p.half}`);
    if (i) assert.ok(RIVER.lengths[i] - RIVER.lengths[i - 1] < 4);
  }
});

test("川は、どのエリアにもかからず、通路とは橋の所だけで交わる", () => {
  for (const { id, center, half } of world.areas) {
    const square = { minX: center.x - half, maxX: center.x + half, minZ: center.z - half, maxZ: center.z + half };
    const gap = Math.min(...RIVER.points.map((p) => outside(p, square) - p.half));
    assert.ok(gap > 0.8, `${id}まで${gap}`);
  }
  const crossed = world.bounds.slice(world.areas.length).filter((passage) => RIVER.points.some((p) => outside(p, passage) < p.half));
  assert.equal(crossed.length, 1);
  assert.ok(RIVER.points.filter((p) => outside(p, crossed[0]) === 0).every(nearBridge));
});

test("岸へ寄せた舟は、川のどこからでも水の上へ戻る", () => {
  for (let along = 0; along <= RIVER.length; along += 5) {
    const { x, z, heading } = onRiver(along);
    for (const reach of [-9, -4, 0, 4, 9]) {
      const p = keepAfloat({ x: x + Math.cos(heading) * reach, z: z - Math.sin(heading) * reach }, 0.8);
      assert.ok(gapToRiver(p) <= -0.79, `${along}m、横へ${reach}mで${gapToRiver(p)}`);
    }
  }
});

test("橋は、両端で地面とそろい、車で上れて、下を舟が通れる高さになる", () => {
  const { heightAt, half } = BRIDGE_TERRAIN;
  assert.equal(heightAt(-half, 0), 0);
  assert.equal(heightAt(half, 0), 0);
  assert.equal(world.heightAt(BRIDGE.x, BRIDGE.z), BRIDGE.rise);
  for (let x = -half; x < half; x += 0.2) assert.ok(Math.abs(heightAt(x + 0.2, 0) - heightAt(x, 0)) / 0.2 < CAR_CLIMB);
  for (let x = -2; x <= 2; x += 0.5) assert.ok(heightAt(x, 0) > 1.6);
});

test("橋の上と、そのすぐ横には、通り道をふさぐ物がない", () => {
  const blocking = world.areas.flatMap(({ obstacles }) => obstacles).filter((o) => "r" in o && nearBridge(o));
  assert.deepEqual(blocking, []);
});

test("5つの船着き場は、陸から水の上まで届く", () => {
  assert.equal(LANDINGS.length, 5);
  for (const { id, from, to } of LANDINGS) {
    assert.ok(gapToRiver(from) > 0, id);
    assert.ok(gapToRiver(to) < -1, id);
  }
});

test("川に沿うエリアを外した町には、川を流さない", () => {
  assert.equal(createWorld([AREAS.meadow, AREAS.forest]).river, false);
});
