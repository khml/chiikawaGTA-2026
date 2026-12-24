import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { distanceToLine } from "../src/layout.js";

const areas = Object.values(AREAS);

function plainly(p, points) {
  return Math.min(...points.slice(1).map((b, i) => {
    const a = points[i];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
  }));
}
const spots = Array.from({ length: 41 * 41 }, (_, i) => ({ x: (i % 41) * 3.3 - 66, z: Math.floor(i / 41) * 3.3 - 66 }));

describe("道までの距離", () => {
  it("どのエリアのどこでも、すべての線分を調べた答えと同じ", () => {
    for (const area of areas) {
      const lines = [...area.roads.map(({ points }) => points), ...area.passages];
      for (const p of spots) {
        const expected = Math.min(...lines.map((points) => plainly(p, points)));
        assert.ok(Math.abs(area.distanceToRoad(p) - expected) < 1e-9, `${area.id} ${p.x},${p.z}`);
      }
    }
  });

  it("散歩道までの距離も、すべての線分を調べた答えと同じ", () => {
    for (const { points } of areas.flatMap(({ circuits }) => circuits)) {
      for (const p of spots) assert.ok(Math.abs(distanceToLine(p, points) - plainly(p, points)) < 1e-9);
    }
  });

  it("2点だけの線でも測れる", () => {
    assert.equal(distanceToLine({ x: 1, z: 3 }, [{ x: 0, z: 0 }, { x: 2, z: 0 }]), 3);
    assert.equal(distanceToLine({ x: 5, z: 4 }, [{ x: 0, z: 0 }, { x: 2, z: 0 }]), 5);
  });
});
