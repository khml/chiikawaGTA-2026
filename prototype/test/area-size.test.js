import assert from "node:assert/strict";
import { test } from "node:test";
import { template } from "../src/areas/_template/index.js";
import * as AREAS from "../src/areas/index.js";
import { HALF_SIZE, PASSAGE_LENGTH } from "../src/layout.ts";
import { mapWindow } from "../src/minimap.js";
import { hedge } from "../src/scenery.ts";
import { createWorld } from "../src/world.ts";

const hub = Object.values(AREAS).find((area) => !area.side);

test("広さを書いていないエリアは60m四方になる", () => {
  const world = createWorld(Object.values(AREAS));
  const unsized = Object.values(AREAS).filter((area) => area.side && !area.half).map(({ id }) => id);
  assert.ok(unsized.length);
  for (const { half, id } of world.areas.filter(({ id }) => unsized.includes(id))) assert.equal(half, HALF_SIZE, id);
});

test("広さを書いたエリアは、通路の長さを変えずに、隣との間隔と歩ける範囲が広がる", () => {
  const world = createWorld([hub, { ...template, half: 45 }]);
  const [, wide] = world.areas;
  const distance = Math.hypot(wide.center.x, wide.center.z);
  assert.equal(distance, hub.half + PASSAGE_LENGTH + 45);
  assert.equal(world.bounds[1].maxX - world.bounds[1].minX, 90);
  assert.equal(world.areaAt({ x: wide.center.x + 44, z: wide.center.z }).id, template.id);
});

test("地図は、通路を進むにつれて、次のエリアの広さへ移る", () => {
  const { areas } = createWorld([hub, { ...template, half: 50 }]);
  const [, wide] = areas;
  const gap = hub.half + PASSAGE_LENGTH + 50;
  const along = (d) => ({ x: (wide.center.x / gap) * d, z: (wide.center.z / gap) * d });
  assert.equal(mapWindow(along(hub.half), areas).half, hub.half);
  assert.equal(mapWindow(along(hub.half + PASSAGE_LENGTH / 2), areas).half, (hub.half + 50) / 2);
  assert.equal(mapWindow(along(gap), areas).half, 50);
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
