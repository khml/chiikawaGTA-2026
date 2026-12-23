import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { findField, keepOutOf, localIn, makeClear, pointIn } from "../src/clearing.ts";
import { HALF_SIZE, ROAD_WIDTH } from "../src/layout.js";
import { doorsOf } from "../src/rooms.ts";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const areas = world.areas.map((a) => ({ ...a, residents: a.local.residents, meals: a.local.meals }));
const doors = doorsOf(world.areas);
const obstacles = world.areas.flatMap((a) => a.obstacles);
const car = { x: 0, z: -80 };
const isClear = makeClear({ world, obstacles, keepOut: keepOutOf({ areas, doors, cars: [{ circles: [{ ...car, r: 0.8 }] }] }) });

test("道と通路の上は、立ち止まる場所にしない", () => {
  for (const area of world.areas) {
    for (const line of [...area.roads.map((r) => r.points), ...area.passages]) {
      for (const p of line) assert.equal(isClear(p), false, `${area.id} ${p.x},${p.z}`);
    }
  }
});

test("扉の前、依頼の印、住人のそば、停めた車のそばは、立ち止まる場所にしない", () => {
  assert.ok(doors.length > 0);
  for (const door of doors) assert.equal(isClear(door), false);
  for (const area of world.areas) for (const { start } of area.missions) assert.equal(isClear(start), false);
  for (const { center, local } of world.areas) {
    for (const r of local.residents ?? []) assert.equal(isClear({ x: r.x + center.x, z: r.z + center.z }), false);
  }
  assert.equal(isClear(car), false);
});

test("どのエリアでも、近くに遊び場が見つかり、全体が道から離れて空いている", () => {
  for (const area of world.areas) {
    const field = findField(isClear, area.center, [{ length: 6, half: 1.5 }, { length: 4.5, half: 1.5 }]);
    assert.ok(field, area.id);
    assert.ok(Math.hypot(field.x - area.center.x, field.z - area.center.z) <= 20.01);
    for (let along = -field.length / 2; along <= field.length / 2; along += field.length / 8) {
      for (const across of [-field.half, 0, field.half]) {
        const p = pointIn(field, along, across);
        assert.ok(isClear(p) && world.areaAt(p).distanceToRoad(p) >= ROAD_WIDTH / 2, `${area.id} ${p.x},${p.z}`);
      }
    }
  }
});

test("空いた所が無ければ、遊び場は無いと答える", () => {
  assert.equal(findField(() => false, { x: 0, z: 0 }, [{ length: 4, half: 1 }]), null);
});

test("遊び場の中の位置は、奥行きと横に読み替えて戻せる", () => {
  const field = { x: 3, z: -2, dir: { x: 0.6, z: 0.8 } };
  const { along, across } = localIn(field, pointIn(field, 2, -1));
  assert.ok(Math.abs(along - 2) < 1e-9 && Math.abs(across + 1) < 1e-9);
});

test("どの地点でも、エリアの端、道、邪魔な物からの距離を直接測ったときと同じ答えになる", () => {
  const keepOut = keepOutOf({ areas, doors, cars: [] });
  const asked = makeClear({ world, obstacles, keepOut });
  const gap = (o, p) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r
    : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));
  const measured = (p) => {
    const area = world.areaAt(p);
    return Boolean(area) && Math.max(Math.abs(p.x - area.center.x), Math.abs(p.z - area.center.z)) <= area.half - 1
      && area.distanceToRoad(p) >= ROAD_WIDTH / 2 + 0.3
      && keepOut.every((o) => gap(o, p) >= 0) && obstacles.every((o) => gap(o, p) >= 0.36);
  };
  for (const { center, half } of world.areas) {
    for (let i = 0; i < 3000; i++) {
      const p = { x: center.x + Math.sin(i * 12.9) * (half + 4), z: center.z + Math.sin(i * 78.2) * (half + 4) };
      assert.equal(asked(p), measured(p), `${p.x},${p.z}`);
    }
  }
});
