import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { RUN_SPEED } from "../src/character.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { BRIDGE, BRIDGE_TERRAIN, gapToRiver, keepAfloat, LANDINGS, nearBridge, nearestOnRiver, onRiver, RIVER } from "../src/river.ts";
import { CAR_CLIMB, climbStep, useGround } from "../src/terrain.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { CAR_RADIUS, carCircles, collideCar, driveCar } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const beach = world.areas.find(({ id }) => id === "beach");
before(() => useGround(world.heightAt));
after(() => useGround(null));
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

const obstacles = world.areas.flatMap((area) => area.obstacles);
/** 川の両岸の水ぎわを、上流から 4m おきに並べる。 */
const BANKS = Array.from({ length: Math.floor(RIVER.length / 4) + 1 }, (_, i) => onRiver(i * 4)).flatMap(({ x, z, heading }, i) => {
  const half = nearestOnRiver({ x, z }).half;
  return [1, -1].map((side) => ({
    name: `上流から${i * 4}mの${side > 0 ? "左" : "右"}岸`,
    middle: { x, z },
    edge: { x: x + Math.cos(heading) * side * (half + 0.1), z: z - Math.sin(heading) * side * (half + 0.1) },
  }));
});
const inTown = (p, r) => world.bounds.some((b) => p.x >= b.minX + r - 1e-6 && p.x <= b.maxX - r + 1e-6 && p.z >= b.minZ + r - 1e-6 && p.z <= b.maxZ - r + 1e-6);
const dry = (p) => gapToRiver(p) >= 0 || nearBridge(p);
/** 町の中心から、半径 r の体で物に触れずにたどれる点。水ぎわへ直に置くと、行けないはずの茂みの裏から始まってしまう。 */
function reachable(r, cell = 0.5) {
  const blocked = new Set();
  const key = (i, k) => `${i},${k}`;
  for (const o of obstacles) {
    const [minX, maxX, minZ, maxZ] = "r" in o ? [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r] : [o.minX, o.maxX, o.minZ, o.maxZ];
    for (let i = Math.ceil((minX - r) / cell); i <= (maxX + r) / cell; i++) {
      for (let k = Math.ceil((minZ - r) / cell); k <= (maxZ + r) / cell; k++) {
        const [x, z] = [i * cell, k * cell];
        const gap = "r" in o ? Math.hypot(x - o.x, z - o.z) - o.r
          : Math.hypot(x - Math.max(minX, Math.min(x, maxX)), z - Math.max(minZ, Math.min(z, maxZ)));
        if (gap < r) blocked.add(key(i, k));
      }
    }
  }
  const found = [[0, 0]];
  const seen = new Set([key(0, 0)]);
  for (const [i, k] of found) {
    for (const [ni, nk] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
      const id = key(ni, nk);
      if (seen.has(id) || blocked.has(id) || !inTown({ x: ni * cell, z: nk * cell }, r)) continue;
      seen.add(id);
      found.push([ni, nk]);
    }
  }
  return found.map(([i, k]) => ({ x: i * cell, z: k * cell }));
}
const nearestOf = (points, to) => points.reduce((a, b) => (Math.hypot(a.x - to.x, a.z - to.z) <= Math.hypot(b.x - to.x, b.z - to.z) ? a : b));
const headingTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
/** 川までの道のりを走り切ってから、さらに押し続ける秒数。 */
const secondsTo = (from, to) => Math.min(12, Math.hypot(to.x - from.x, to.z - from.z) / RUN_SPEED) + 1;

/** p から reach の内にある物。全部の物を毎刻み調べると、時間がかかりすぎる。 */
const around = (p, reach) => obstacles.filter((o) => Math.hypot(p.x - (o.x ?? (o.minX + o.maxX) / 2), p.z - (o.z ?? (o.minZ + o.maxZ) / 2)) < reach + (o.r ?? (o.maxX - o.minX + o.maxZ - o.minZ) / 2));
const walk = (p, angle, near) => climbStep(p, resolvePosition(
  { x: p.x + Math.sin(angle) * RUN_SPEED * TICK_SECONDS, z: p.z + Math.cos(angle) * RUN_SPEED * TICK_SECONDS }, near, world.bounds));

test("川に沿ったどこから川へ向かって走っても、町の外や水の中へ出ず、その場から離れられる", () => {
  const starts = reachable(BODY_RADIUS);
  for (const { name, edge, middle } of BANKS) {
    let p = nearestOf(starts, edge);
    const angle = headingTo(p, middle);
    const seconds = secondsTo(p, middle);
    const near = around(p, seconds * RUN_SPEED + 12);
    for (let t = seconds; t > 0; t -= TICK_SECONDS) {
      p = walk(p, angle, near);
      assert.ok(inTown(p, BODY_RADIUS) && dry(p), `${name}へ向かって(${p.x.toFixed(1)}, ${p.z.toFixed(1)})へ出た`);
    }
    const free = Array.from({ length: 8 }, (_, k) => angle + Math.PI + (k * Math.PI) / 4).some((way) => {
      let q = p;
      for (let t = 0; t < 2.5; t += TICK_SECONDS) {
        q = walk(q, way, near);
        if (Math.hypot(q.x - p.x, q.z - p.z) > 3) return true;
      }
      return false;
    });
    assert.ok(free, `${name}の(${p.x.toFixed(1)}, ${p.z.toFixed(1)})から動けない`);
  }
});

const PEDALS = [{ back: true }, { back: true, left: true }, { back: true, right: true },
  { forward: true }, { forward: true, left: true }, { forward: true, right: true }];
const drive = (car, input, near) => collideCar(driveCar(car, input, TICK_SECONDS), near, world.bounds);

/** 1秒ずつの操作をつないで、start から 5m 離れられるか。 */
function canDriveAway(start) {
  const near = around(start, 12);
  const gone = (car) => Math.hypot(car.x - start.x, car.z - start.z) > 5;
  // ほとんどの所は、1つの操作を続けるだけで出られる。切り返しの組み合わせは、それで出られない所だけ調べる
  for (const input of PEDALS) {
    let car = start;
    for (let t = 0; t < 180; t++) {
      car = drive(car, input, near);
      if (gone(car)) return true;
    }
  }
  const queue = [start];
  const seen = new Set();
  for (let n = 0; n < queue.length && n < 400; n++) {
    for (const input of PEDALS) {
      let car = queue[n];
      for (let t = 0; t < 60; t++) car = drive(car, input, near);
      if (gone(car)) return true;
      // 粗くまとめると、切り返しを重ねれば出られる車を、出られないと数える
      const key = `${Math.round(car.x * 10)},${Math.round(car.z * 10)},${Math.round(car.heading * 10)}`;
      if (!seen.has(key)) queue.push(car);
      seen.add(key);
    }
  }
  return false;
}

test("川に沿ったどこから川へ向かって車を走らせても、町の外や水の中へ出ず、その場から離れられる", () => {
  // 車の中心から、前後の円の外側まで
  const starts = reachable(1.45);
  for (const { name, edge, middle } of BANKS) {
    const from = nearestOf(starts, edge);
    let car = { ...from, heading: headingTo(from, middle), speed: 0, steer: 0 };
    const seconds = secondsTo(from, middle);
    let near;
    for (let i = 0; i < seconds / TICK_SECONDS; i++) {
      // 30刻み（0.5秒）で進むのは 4m ほどなので、その間は同じ物だけを調べれば足りる
      if (i % 30 === 0) near = around(car, 10);
      car = drive(car, { forward: true }, near);
      assert.ok(carCircles(car).every((c) => inTown(c, CAR_RADIUS - 0.05)) && dry(car), `${name}へ向かって(${car.x.toFixed(1)}, ${car.z.toFixed(1)})へ出た`);
    }
    assert.ok(canDriveAway({ ...car, speed: 0, steer: 0 }), `${name}の(${car.x.toFixed(1)}, ${car.z.toFixed(1)})から動けない`);
  }
});
