import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { rope, shoreAt } from "../src/areas/beach/area.ts";
import { coastAt } from "../src/areas/beach/cape.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const beach = world.areas.find(({ id }) => id === "beach");
const CELL = 0.5;

test("海辺を端まで歩いても泳いでも、岬の上のほかは、囲いの外の海へは回り込めない", () => {
  const { center, half } = beach;
  // 泳ぐキャラを止めない、水の印の付いた物は除く
  const walls = beach.obstacles.filter((o) => !o.water);
  const free = (p) => {
    const near = walls.filter((o) => !("r" in o) || Math.hypot(o.x - p.x, o.z - p.z) < o.r + 1);
    const q = resolvePosition(p, near, world.bounds, BODY_RADIUS);
    return Math.hypot(p.x - q.x, p.z - q.z) < 0.05;
  };
  const seen = new Set();
  const queue = [[0, 8]];
  let swam = false;
  while (queue.length) {
    const [i, k] = queue.pop();
    const [x, z] = [i * CELL, k * CELL];
    if (seen.has(`${i},${k}`) || z < -half) continue;
    seen.add(`${i},${k}`);
    if (!free({ x: center.x + x, z: center.z + z })) continue;
    if (z > 18 && !(Math.abs(x) > 30 && z < coastAt(shoreAt, x) + 1)) {
      swam = true;
      assert.ok(Math.abs(x) < rope.x && z < rope.z, `(${x}, ${z})まで出られる`);
    }
    queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  assert.ok(swam, "海へ入れない");
});
