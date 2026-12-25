// ブラウザの確認で使う操縦役の道探し。道が見つからないと、遊べる依頼まで不合格になる。
import assert from "node:assert/strict";
import { test } from "node:test";
import { findPath } from "../e2e/pilot.mjs";
import { carCircles } from "../src/vehicle.ts";

const bounds = [{ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }];
const goal = { x: 8, z: 1 };
const start = { x: -12, z: 0 };
const headings = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);

for (const mode of ["walk", "drive"]) {
  test(`目的地の真上に車が止まっていても、道が見つかる（${mode}）`, () => {
    for (const dx of [-0.6, -0.3, 0, 0.3, 0.6]) {
      for (const heading of headings) {
        const obstacles = carCircles({ x: goal.x + dx, z: goal.z, heading });
        assert.ok(findPath({ bounds, obstacles, lines: [] }, start, goal, mode), `ずれ${dx} 向き${heading.toFixed(2)}`);
      }
    }
  });
}

test("途中が端から端までふさがっていれば、道は見つからない", () => {
  const wall = [{ minX: -1, maxX: 1, minZ: -20, maxZ: 20 }];
  for (const mode of ["walk", "drive"]) assert.equal(findPath({ bounds, obstacles: wall, lines: [] }, start, goal, mode), null);
});
