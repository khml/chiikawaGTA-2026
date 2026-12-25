import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { distanceToLine, ROAD_WIDTH } from "../src/layout.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { doorsOf } from "../src/rooms.ts";
import { BOX, emptyWorks, give, isBuilt, restoreWorks, WORKS, worksSolids } from "../src/town-works.ts";
import { CAR_RADIUS, carCircles, collideCar } from "../src/vehicle.ts";
import { VILLAGER_RADIUS, Villagers, residentsIn } from "../src/villagers.ts";
import { createWorld } from "../src/world.ts";

// cast.js はモデルを読み込むので、node からは読めない。始めの立ち位置だけを写す
const STARTS = [{ x: 0, z: 0 }, { x: -1.1, z: -0.3 }, { x: 1.1, z: -0.3 }, { x: -2.1, z: -0.6 }];

const world = createWorld(Object.values(AREAS));
const areaOf = (id) => world.areas.find((area) => area.id === id);
const full = { paid: Object.fromEntries(WORKS.map(({ id, cost }) => [id, cost])) };
const solids = worksSolids(world.areas, full);
const gap = (p, o) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r : Math.hypot(
  Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));
const placed = [{ id: "box", area: BOX.area }, ...WORKS.filter(({ at }) => at)].map((work) => ({
  ...work, area: areaOf(work.area), solids: solids.filter((o) => o.id.startsWith(`works:${work.id}:`)),
}));

test("町に建つ物は5つで、5つのエリアに1つずつある", () => {
  assert.deepEqual(WORKS.filter(({ at }) => at).map(({ area }) => area).sort(), // 町づくりは、草原と、草原に接するエリアだけ
  world.areas.filter(({ beyond }) => !beyond).map(({ id }) => id).sort());
});

test("お金は、持っている分と足りない分を超えずに入る", () => {
  assert.deepEqual(give(emptyWorks(), 250, "fountain", 100), { pay: 100, state: { paid: { fountain: 100 } } });
  assert.equal(give(emptyWorks(), 70, "fountain", 100).pay, 70);
  assert.equal(give(emptyWorks(), 0, "fountain", 100).pay, 0);
  const almost = { paid: { fountain: 1950 } };
  const last = give(almost, 500, "fountain", 100);
  assert.equal(last.pay, 50);
  assert.ok(isBuilt(last.state, "fountain"));
  assert.equal(give(last.state, 500, "fountain", 100).pay, 0);
});

test("壊れた記録や、費用を超える記録からは、使える額だけが戻る", () => {
  for (const saved of [null, 3, "x", {}, { paid: null }]) assert.deepEqual(restoreWorks(saved), emptyWorks());
  assert.deepEqual(restoreWorks({ paid: { fountain: 1e9, lighthouse: -1, path: 1.5, wheel: "9", pinwheels: 300, other: 4 } }),
    { paid: { fountain: 2000, pinwheels: 300 } });
});

test("建つまでは、箱のほかに通れない所は増えない", () => {
  assert.deepEqual(worksSolids(world.areas, emptyWorks()).map(({ id }) => id), ["works:box:0"]);
});

for (const { id, area, solids: own } of placed) {
  test(`${id}：道、通路、住人の散歩道、停めてある車をふさがない`, () => {
    assert.ok(own.length);
    for (const o of own) {
      assert.ok(area.distanceToRoad(o) - o.r > ROAD_WIDTH / 2, "道");
      for (const { points } of area.circuits) assert.ok(distanceToLine(o, points) - o.r > VILLAGER_RADIUS, "散歩道");
      for (const c of area.parking.flatMap(carCircles)) assert.ok(gap(c, o) > CAR_RADIUS, "駐車");
    }
  });

  test(`${id}：依頼の場所、食事の場所、住人の持ち場、部屋の扉、お店と掲示板をふさがない`, () => {
    const { center, local } = area;
    const move = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
    const spots = [
      ...area.missions.flatMap(({ start, stages }) => [start, ...stages.flatMap(({ targets }) => targets)]),
      ...(local.meals ?? []).map(move), ...(local.residents ?? []).map(move), ...doorsOf([area]),
      ...(area.shop ? [area.shop, area.notice] : []), area.doorstep,
    ];
    for (const spot of spots) for (const o of own) assert.ok(gap(spot, o) > BODY_RADIUS + 0.3, JSON.stringify(spot));
  });

  test(`${id}：元からある物に重ならず、水辺の釣り場をふさがない`, () => {
    for (const o of own) {
      for (const other of area.obstacles) assert.ok(gap(o, other) > o.r, JSON.stringify(other));
      for (const mark of area.landmarks) assert.ok(Math.hypot(mark.x - o.x, mark.z - o.z) > o.r + mark.r - 0.6 || mark.kind === "ferris", mark.kind);
      for (const pond of area.ponds) assert.ok(Math.hypot(pond.x - o.x, pond.z - o.z) - o.r > Math.max(pond.rx, pond.rz) + 2, "池の岸");
      if (area.sea) assert.ok(o.z - area.center.z + o.r < area.sea.shoreAt(o.x - area.center.x) - 2, "波打ち際");
    }
  });
}

test("建ったあとも、住人は5分歩いて、町づくりの物にめり込まない", () => {
  for (const area of world.areas) {
    const villagers = new Villagers(area.circuits, area.villagers, residentsIn(area));
    for (let t = 0; t < 300; t += 1 / 30) {
      villagers.update(1 / 30, [], [], null);
      for (const v of villagers.list) for (const o of solids) assert.ok(gap(v, o) > 0, o.id);
    }
  }
});

test("始めにキャラが立つ所は、町づくりの物から離れている", () => {
  for (const spot of STARTS) for (const o of solids) assert.ok(gap(spot, o) > BODY_RADIUS, o.id);
});

test("どの建物にも、車は突っ込んでも通り抜けない", () => {
  for (const { id, solids: own } of placed) {
    for (const o of own) {
      let car = { x: o.x, z: o.z - 5, heading: 0, speed: 8 };
      for (let t = 0; t < 2; t += 1 / 60) {
        car = collideCar({ ...car, speed: 8, z: car.z + 8 / 60 }, own, 500);
        for (const c of carCircles(car)) for (const other of own) assert.ok(gap(c, other) > CAR_RADIUS - 0.2, id);
      }
      assert.ok(Math.hypot(car.x - o.x, car.z - o.z) < 20);
    }
  }
});

test("飾り道は、手すりの間を端から歩け、横からは入れない", () => {
  const own = solids.filter((o) => o.id.startsWith("works:path:"));
  const { center } = areaOf("forest");
  const { at } = WORKS.find(({ id }) => id === "path");
  const middle = { x: center.x + at.x, z: center.z + at.z };
  let p = { x: middle.x - 3.5, z: middle.z };
  for (let i = 0; i < 700; i++) p = resolvePosition({ x: p.x + 0.01, z: p.z }, own, 500);
  assert.ok(p.x > middle.x + 3 && Math.abs(p.z - middle.z) < 0.1);
  let side = { x: middle.x + 0.5, z: middle.z - 2 };
  for (let i = 0; i < 300; i++) side = resolvePosition({ x: side.x, z: side.z + 0.01 }, own, 500);
  assert.ok(side.z < middle.z - 0.8);
});
