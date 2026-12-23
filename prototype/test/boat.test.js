import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { ashore, boatCircles, createBoat, dockAt, mooring, nearestLanding, stepBoat } from "../src/boat.ts";
import { resolvePosition } from "../src/movement.ts";
import { BRIDGE_PILLARS, gapToRiver, nearestOnRiver, onRiver, RIVER } from "../src/river.ts";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const DT = 1 / 60;
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 川の真ん中の、少し先を見てこぐ。way は、下りが1、上りが-1。 */
function row(boat, goal, way, seconds, others = []) {
  for (let t = 0; t < seconds; t += DT) {
    const { along } = nearestOnRiver(boat);
    if ((goal - along) * way <= 0) return t;
    const aim = onRiver(Math.max(0, Math.min(RIVER.length, along + way * 7)));
    const off = angle(Math.atan2(aim.x - boat.x, aim.z - boat.z) - boat.heading);
    stepBoat(boat, { push: 1, steer: Math.max(-1, Math.min(1, off * 3)) }, DT, others);
  }
  return Infinity;
}

test("山のふもとから海まで下れ、海から山のふもとまで上れる。下りのほうが速い", () => {
  const top = onRiver(6);
  const down = row(createBoat(top, top.heading), RIVER.length - 8, 1, 200);
  const sea = onRiver(RIVER.length - 8);
  const up = row(createBoat(sea, sea.heading + Math.PI), 6, -1, 260);
  assert.ok(down < 130 && up < 160 && down < up - 5, `下り${down.toFixed(0)}秒、上り${up.toFixed(0)}秒`);
});

test("どこで、どちらを向いてこぎ続けても、舟は水の上にいて、柱に重ならない", () => {
  for (let along = 5; along < RIVER.length; along += 24) {
    for (let k = 0; k < 6; k++) {
      const at = onRiver(along);
      const boat = createBoat(at, at.heading + (k * Math.PI) / 3);
      for (let t = 0; t < 6; t += DT) {
        stepBoat(boat, { push: 1, steer: k % 3 === 2 ? 0.4 : 0 }, DT);
        for (const c of boatCircles(boat)) {
          assert.ok(gapToRiver(c) < -c.r + 0.25, `${along}m 向き${k}: 岸まで${gapToRiver(c)}`);
          for (const o of BRIDGE_PILLARS) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > c.r + o.r - 0.25);
        }
      }
    }
  }
});

test("岸や柱へまっすぐ突っ込んでも、向きを変えるか後ろへこげば、また進める", () => {
  const spots = [...Array.from({ length: 16 }, (_, i) => onRiver(10 + i * 24)), ...BRIDGE_PILLARS.map((o) => ({ ...onRiver(nearestOnRiver(o).along) }))];
  for (const at of spots) {
    for (const turn of [Math.PI / 2, -Math.PI / 2]) {
      const boat = createBoat(at, at.heading + turn);
      for (let t = 0; t < 4; t += DT) stepBoat(boat, { push: 1, steer: 0 }, DT);
      const { along } = nearestOnRiver(boat);
      const way = along > RIVER.length / 2 ? -1 : 1;
      assert.ok(row(boat, along + way * 12, way, 14) < 14, `(${at.x.toFixed(0)}, ${at.z.toFixed(0)})`);
    }
  }
});

test("川の真ん中にほかの舟がいても、よけて先へ進める", () => {
  for (const along of [60, 200, 300]) {
    const others = boatCircles(onRiver(along + 12));
    const at = onRiver(along);
    assert.ok(row(createBoat(at, at.heading), along + 25, 1, 30, others) < 30, `${along}m`);
  }
});

test("こがずに流されても、船着き場につないだ舟はその場で返せる", () => {
  for (const landing of world.landings) {
    const at = mooring(landing);
    assert.equal(dockAt(at, world.landings), landing);
    const boat = createBoat(at, at.heading);
    for (let t = 0; t < 2; t += DT) stepBoat(boat, { push: 0, steer: 0 }, DT);
    assert.equal(dockAt(boat, world.landings), landing, landing.id);
  }
});

test("どの船着き場で4人が降りても、陸の上の、物の外の、別々の場所に立つ", () => {
  const obstacles = world.areas.flatMap((area) => area.obstacles);
  for (const landing of world.landings) {
    const spots = ashore(landing, 4, obstacles, world.bounds);
    assert.equal(spots.length, 4);
    for (const [i, p] of spots.entries()) {
      const q = resolvePosition(p, obstacles, world.bounds);
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.02, `${landing.id} ${i}`);
      assert.ok(gapToRiver(p) > 0, `${landing.id}は陸`);
      assert.ok(spots.every((o, k) => k === i || Math.hypot(o.x - p.x, o.z - p.z) > 0.7), `${landing.id}で重ならない`);
    }
  }
});

test("川の途中で降りると、いちばん近い船着き場へ送られる", () => {
  for (const landing of world.landings) assert.equal(nearestLanding(landing.to, world.landings), landing);
});
