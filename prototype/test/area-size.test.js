import assert from "node:assert/strict";
import { test } from "node:test";
import { template } from "../src/areas/_template/index.js";
import * as AREAS from "../src/areas/index.js";
import { HALF_SIZE, PASSAGE_LENGTH } from "../src/layout.js";
import { mapWindow } from "../src/minimap.js";
import { hedge } from "../src/scenery.js";
import { createWorld } from "../src/world.js";

const hub = Object.values(AREAS).find((area) => !area.side);

test("広さを書いていないエリアは60m四方になる", () => {
  const world = createWorld(Object.values(AREAS));
  for (const { half } of world.areas) assert.equal(half, HALF_SIZE);
});

test("広さを書いたエリアは、通路の長さを変えずに、隣との間隔と歩ける範囲が広がる", () => {
  const world = createWorld([hub, { ...template, half: 45 }]);
  const [, wide] = world.areas;
  const distance = Math.hypot(wide.center.x, wide.center.z);
  assert.equal(distance, HALF_SIZE + PASSAGE_LENGTH + 45);
  assert.equal(world.bounds[1].maxX - world.bounds[1].minX, 90);
  assert.equal(world.areaAt({ x: wide.center.x + 44, z: wide.center.z }).id, template.id);
});

test("地図は、通路を進むにつれて、次のエリアの広さへ移る", () => {
  const { areas } = createWorld([hub, { ...template, half: 50 }]);
  const [, wide] = areas;
  const along = (d) => ({ x: (wide.center.x / 100) * d, z: (wide.center.z / 100) * d });
  assert.equal(mapWindow(along(HALF_SIZE), areas).half, HALF_SIZE);
  assert.equal(mapWindow(along(HALF_SIZE + PASSAGE_LENGTH / 2), areas).half, 40);
  assert.equal(mapWindow(along(100), areas).half, 50);
});

test("広いエリアの囲いの茂みも、すき間なく並ぶ", () => {
  for (const half of [HALF_SIZE, 60, 80]) {
    const bushes = hedge(half);
    bushes.forEach((bush, i) => {
      const next = bushes[(i + 1) % bushes.length];
      assert.ok(Math.hypot(next.x - bush.x, next.z - bush.z) < bush.solid + next.solid + 0.72, `${half}m ${i}`);
    });
  }
});
