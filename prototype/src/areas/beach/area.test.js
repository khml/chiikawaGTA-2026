import assert from "node:assert/strict";
import { test } from "node:test";
import { resolvePosition } from "../../movement.js";
import { CAR_RADIUS } from "../../vehicle.js";
import { meadow } from "../meadow/index.js";
import { createWorld } from "../../world.js";
import { shoreAt } from "./area.js";
import { beach } from "./index.js";

const { areas: [, area], bounds } = createWorld([meadow, beach]);
const local = (x, z) => ({ x: x + area.center.x, z: z + area.center.z });

/** from から to へまっすぐ歩き続けて、止まった所。 */
function walk(from, to, radius) {
  let p = local(...from);
  const goal = local(...to);
  for (let i = 0; i < 2000; i++) {
    const d = Math.hypot(goal.x - p.x, goal.z - p.z);
    if (d < 0.05) break;
    p = resolvePosition({ x: p.x + ((goal.x - p.x) / d) * 0.05, z: p.z + ((goal.z - p.z) / d) * 0.05 }, area.obstacles, bounds, radius);
  }
  return { x: p.x - area.center.x, z: p.z - area.center.z };
}

test("海には入れず、波打ち際で止まる", () => {
  for (let x = -24; x <= 24; x += 0.5) {
    if (Math.abs(x - beach.pier.x) < 3) continue;
    const { z } = walk([x, 12], [x, 28]);
    assert.ok(z < shoreAt(x) + 1, `x=${x} z=${z}`);
  }
});

test("桟橋は先端まで歩けて、海へは落ちない", () => {
  const { x, to, half } = beach.pier;
  assert.ok(walk([x, 13], [x, to - 1]).z > to - 1.2);
  assert.ok(walk([x, to - 1.2], [x, to + 6]).z < to);
  for (const edge of [-1, 1]) assert.ok(Math.abs(walk([x, 21], [x + edge * 6, 21]).x - x) < half + 0.3);
});

test("橋は車で渡れる", () => {
  const { x, z } = beach.bridge;
  assert.ok(walk([x, z - 7], [x, z + 7], CAR_RADIUS).z > z + 6.8);
});

test("貝がらは、すべて砂浜にある", () => {
  for (const { x, z } of beach.missions[0].stages[0].targets) assert.ok(z > 6 && z < shoreAt(x) - 1, `${x},${z}`);
});
