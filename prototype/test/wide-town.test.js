import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { baseMeadow } from "../src/areas/meadow/area.js";
import { widen } from "../src/areas/meadow/outskirts.js";
import { distanceToLine, HALF_SIZE, PASSAGE_LENGTH, ROAD_WIDTH, SIDES, trialHalf } from "../src/layout.js";
import { LOOSE_PLACES, SET_RADIUS } from "../src/loose.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.js";
import { Traffic } from "../src/traffic.js";
import { CAR_RADIUS } from "../src/vehicle.js";
import { createWorld } from "../src/world.js";

const registered = Object.values(AREAS);
const worldOf = (half) => createWorld(registered.map((area) => (area.side ? area : widen(baseMeadow, half))));
const usual = worldOf(HALF_SIZE);
const relative = (area, list) => list.map((p) => ({ ...p, x: p.x - area.center.x, z: p.z - area.center.z }));
const near = (actual, expected, label) => {
  assert.equal(actual.length, expected.length, label);
  actual.forEach((p, i) => assert.ok(Math.hypot(p.x - expected[i].x, p.z - expected[i].z) < 1e-9, `${label} ${i}`));
};

test("URLの #town= が120か160のときだけ草原が広がり、ほかの指定と一緒に使える", () => {
  assert.equal(trialHalf("#town=120"), 60);
  assert.equal(trialHalf("#area=field&town=160"), 80);
  for (const hash of [undefined, "", "#area=beach", "#town=999", "#town="]) assert.equal(trialHalf(hash), HALF_SIZE, hash);
});

test("指定がなければ、草原は60m四方のまま", () => {
  assert.equal(AREAS.meadow.half ?? HALF_SIZE, HALF_SIZE);
  assert.equal(widen(baseMeadow, HALF_SIZE), baseMeadow);
});

for (const half of [60, 80]) {
  const world = worldOf(half);
  const [meadow] = world.areas;
  const [before] = usual.areas;
  const town = `${half * 2}m`;

  test(`${town}：草原以外の4つのエリアは、広さ、道、置物、依頼が中の座標で変わらず、外へずれる`, () => {
    world.areas.slice(1).forEach((area, i) => {
      const old = usual.areas[i + 1];
      assert.equal(area.half, old.half);
      assert.equal(Math.hypot(area.center.x, area.center.z), half + PASSAGE_LENGTH + area.half);
      for (const key of ["roads", "passages"]) assert.equal(area.local[key].length, old.local[key].length, key);
      assert.deepEqual(area.local.nodes, old.local.nodes);
      assert.deepEqual(area.local.roads, old.local.roads);
      assert.deepEqual(area.local.landmarks, old.local.landmarks);
      assert.deepEqual(area.local.plants, old.local.plants);
      // よそのエリアを回る依頼は行き先がずれるので、エリアの中に始まりも行き先もある依頼を比べる
      const inside = (mission) => mission.stages.every((s) => s.targets.every((p) => usual.areaAt(p) === old));
      old.missions.forEach((mission, k) => {
        assert.equal(area.missions[k].title, mission.title);
        assert.equal(area.missions[k].seconds, mission.seconds);
        near(relative(area, [area.missions[k].start]), relative(old, [mission.start]), mission.title);
        if (inside(mission)) {
          mission.stages.forEach((s, n) => near(relative(area, area.missions[k].stages[n].targets), relative(old, s.targets), mission.title));
        }
      });
    });
  });

  test(`${town}：いまの家、お店、依頼の場所は、草原の真ん中に残る`, () => {
    for (const key of ["shop", "notice", "landmarks", "parking", "circuits", "residents", "doorstep"]) {
      assert.deepEqual(meadow[key], before[key], key);
    }
    for (const [name, node] of Object.entries(before.nodes)) assert.deepEqual(meadow.nodes[name], node);
    const own = (list) => list.filter((m) => m.stages.every((s) => s.targets.every((p) => usual.areaAt(p) === before)));
    for (const mission of own(before.missions)) {
      const same = meadow.missions.find(({ title }) => title === mission.title);
      assert.deepEqual(same.stages.map((s) => s.targets), mission.stages.map((s) => s.targets), mission.title);
    }
  });

  test(`${town}：外側の目印は、いまの草原、道、通路をふさがない`, () => {
    const { houses, groves, plazas } = meadow.outskirts;
    assert.ok(houses.length >= 8 && groves.length >= 8 && plazas.length === 4, `${houses.length} ${groves.length} ${plazas.length}`);
    for (const mark of [...houses, ...groves, ...plazas]) {
      assert.ok(Math.max(Math.abs(mark.x), Math.abs(mark.z)) > HALF_SIZE - 1, JSON.stringify(mark));
    }
    for (const plaza of plazas) {
      assert.ok(meadow.distanceToRoad(plaza) > ROAD_WIDTH / 2 + plaza.r, JSON.stringify(plaza));
    }
    for (const o of meadow.obstacles.filter((o) => "r" in o && !o.kind)) {
      if (Math.max(Math.abs(o.x), Math.abs(o.z)) <= HALF_SIZE) continue;
      assert.ok(meadow.distanceToRoad(o) > ROAD_WIDTH / 2 + o.r, JSON.stringify(o));
    }
  });

  test(`${town}：足した道と目印は、真ん中の押せる物に重ならない`, () => {
    const outside = meadow.obstacles.filter((o) => "r" in o && Math.max(Math.abs(o.x), Math.abs(o.z)) > HALF_SIZE - 1);
    for (const p of LOOSE_PLACES.meadow) {
      assert.ok(meadow.distanceToRoad(p) > ROAD_WIDTH / 2 + SET_RADIUS, `道 ${p.set}`);
      for (const o of outside) assert.ok(Math.hypot(o.x - p.x, o.z - p.z) > o.r + SET_RADIUS, `${p.set} ${JSON.stringify(o)}`);
    }
  });

  test(`${town}：4つのエリアへの通路を車で通れて、囲いの外へは出られない`, () => {
    const obstacles = world.areas.flatMap((area) => area.obstacles);
    for (const line of meadow.passages) {
      for (const p of line) {
        const q = resolvePosition(p, obstacles, world.bounds, CAR_RADIUS);
        assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-9, `(${p.x}, ${p.z})`);
      }
    }
    // 中央から歩いて行ける所が、囲いの茂みの外に届かないこと
    const step = 0.5;
    const seen = new Set(["0,0"]);
    const queue = [[0, 0]];
    let escaped = null;
    while (queue.length && !escaped) {
      const [i, k] = queue.pop();
      for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
        const [x, z] = [a * step, b * step];
        if (seen.has(`${a},${b}`) || Math.max(Math.abs(x), Math.abs(z)) > half) continue;
        seen.add(`${a},${b}`);
        const around = obstacles.filter((o) => !("r" in o) || Math.hypot(o.x - x, o.z - z) < o.r + 1);
        const p = resolvePosition({ x, z }, around, world.bounds, BODY_RADIUS);
        if (Math.hypot(p.x - x, p.z - z) >= 0.05) continue;
        const onPassage = meadow.passages.some((line) => distanceToLine(p, line) < 6);
        if ((x ** 4 + z ** 4) ** 0.25 > half - 1.5 && !onPassage) escaped = [x, z];
        queue.push([a, b]);
      }
    }
    assert.equal(escaped, null);
    for (const { gate } of Object.values(SIDES)) {
      const { x, z } = meadow.nodes[gate];
      assert.ok(seen.has(`${Math.round(x / step)},${Math.round(z / step)}`), gate);
    }
  });

  test(`${town}：町の車が増え、5分走っても止まったままにならない`, () => {
    assert.ok(meadow.traffic > before.traffic);
    const traffic = new Traffic(meadow, meadow.traffic);
    const far = { x: 1000, z: 1000 };
    const moved = traffic.cars.map(() => 0);
    for (let t = 0; t < 300 * 60; t++) {
      traffic.update(1 / 60, [], far, meadow.obstacles, world.bounds);
      // 最後の1分に、どの車も進んでいること
      if (t >= 240 * 60) traffic.cars.forEach((car, i) => (moved[i] += car.speed / 60));
    }
    moved.forEach((distance, i) => assert.ok(distance > 20, `車${i} ${distance}`));
  });
}
