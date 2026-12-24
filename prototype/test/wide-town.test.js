import { BASE_RADIUS, doorOf } from "../src/areas/meadow/tower.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { SIZES } from "../src/area-sizes.ts";
import { baseMeadow } from "../src/areas/meadow/area.ts";
import { districtOf, RESERVED, widen } from "../src/areas/meadow/outskirts.ts";
import { distanceToLine, HALF_SIZE, halfOf, outward, PASSAGE_LENGTH, PASSAGE_ROAD_HALF, ROAD_WIDTH, SIDES, TOWN_HALF } from "../src/layout.ts";
import { LOOSE_PLACES, SET_RADIUS } from "../src/loose.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { nearBridge } from "../src/river.ts";
import { Traffic } from "../src/traffic.ts";
import { CAR_RADIUS } from "../src/vehicle.ts";
import { PASSAGE_HALF } from "../src/scenery.ts";
import { createWorld } from "../src/world.ts";

const registered = Object.values(AREAS);
const worldOf = (half) => createWorld(registered.map((area) => (area.side ? area : widen(baseMeadow, half))));
const usual = worldOf(HALF_SIZE);
const relative = (area, list) => list.map((p) => ({ ...p, x: p.x - area.center.x, z: p.z - area.center.z }));
const near = (actual, expected, label) => {
  assert.equal(actual.length, expected.length, label);
  actual.forEach((p, i) => assert.ok(Math.hypot(p.x - expected[i].x, p.z - expected[i].z) < 1e-9, `${label} ${i}`));
};

test("草原は120m四方で、草原に接する4つのエリアは、広さの表の大きさ", () => {
  assert.equal(AREAS.meadow.half, TOWN_HALF);
  assert.equal(TOWN_HALF, 60);
  for (const area of registered.filter(({ side, beyond }) => side && !beyond)) assert.equal(halfOf(area), SIZES[area.id], area.id);
});

const BOULEVARD = ["northwest north", "north lane-north", "lane-north northeast"];
const nameOf = ({ from, to }) => `${from} ${to}`;

const STEP = 0.5;
/** 中央から歩いて行ける所。升目で塗り広げて調べる。 */
function walkable(obstacles, bounds) {
  const seen = new Set(["0,0"]);
  const queue = [[0, 0]];
  const all = [];
  const reach = Math.max(...bounds.flatMap((b) => [-b.minX, b.maxX, -b.minZ, b.maxZ]));
  while (queue.length) {
    const [i, k] = queue.pop();
    for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
      const [x, z] = [a * STEP, b * STEP];
      if (seen.has(`${a},${b}`) || Math.max(Math.abs(x), Math.abs(z)) > reach) continue;
      seen.add(`${a},${b}`);
      const around = obstacles.filter((o) => !("r" in o) || Math.hypot(o.x - x, o.z - z) < o.r + 1);
      const p = resolvePosition({ x, z }, around, bounds, BODY_RADIUS);
      if (Math.hypot(p.x - x, p.z - z) >= 0.05) continue;
      all.push(p);
      queue.push([a, b]);
    }
  }
  const points = new Set(all.map((p) => `${Math.round(p.x / STEP)},${Math.round(p.z / STEP)}`));
  return {
    all,
    has: ({ x, z }) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => points.has(`${Math.round(x / STEP) + a},${Math.round(z / STEP) + b}`))),
    some: (test) => all.some(test),
  };
}

for (const half of [TOWN_HALF]) {
  const world = worldOf(half);
  const [meadow] = world.areas;
  const [before] = usual.areas;
  const town = `${half * 2}m`;

  test(`${town}：草原以外の4つのエリアは、広さ、道、置物、依頼が中の座標で変わらず、外へずれる`, () => {
    world.areas.slice(1).forEach((area, i) => {
      const old = usual.areas[i + 1];
      // エリアの先につないだエリアは、草原でなく、つなぎ元との間隔で決まる
      if (area.beyond) return;
      assert.equal(area.half, old.half);
      assert.equal(Math.hypot(area.center.x, area.center.z), half + PASSAGE_LENGTH + area.half);
      for (const key of ["roads", "passages"]) assert.equal(area.local[key].length, old.local[key].length, key);
      assert.deepEqual(area.local.nodes, old.local.nodes);
      assert.deepEqual(area.local.roads, old.local.roads);
      assert.deepEqual(area.local.landmarks, old.local.landmarks);
      // 船着き場の出入り口と橋のたもとでは、囲いの茂みを植え替えている。番号は並び順なので比べない
      const landings = world.landings.map(({ from }) => ({ x: from.x - area.center.x, z: from.z - area.center.z }));
      const planted = ({ plants }) => plants.filter((p) => landings.every((l) => Math.hypot(p.x - l.x, p.z - l.z) > 5)
        && !nearBridge({ x: p.x + area.center.x, z: p.z + area.center.z })).map(({ id, ...plant }) => plant);
      assert.deepEqual(planted(area.local), planted(old.local));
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
      // 住人の散歩道と目印は、後ろに足した分を除いて比べる
      assert.deepEqual(["circuits", "landmarks"].includes(key) ? meadow[key].slice(0, before[key].length) : meadow[key], before[key], key);
    }
    for (const [name, node] of Object.entries(before.nodes)) assert.deepEqual(meadow.nodes[name], node);
    const own = (list) => list.filter((m) => m.stages.every((s) => s.targets.every((p) => usual.areaAt(p) === before)));
    for (const mission of own(before.missions)) {
      const same = meadow.missions.find(({ title }) => title === mission.title);
      assert.deepEqual(same.stages.map((s) => s.targets), mission.stages.map((s) => s.targets), mission.title);
    }
  });

  test(`${town}：幅が10mなのは草原の大通りの3本だけで、ほかの道と通路は幅を持たない`, () => {
    for (const area of world.areas) {
      const wide = area.roads.filter((road) => "half" in road);
      assert.deepEqual(wide.map(nameOf).sort(), area.id === "meadow" ? [...BOULEVARD].sort() : [], area.id);
      for (const road of wide) assert.equal(road.half, 5, nameOf(road));
    }
  });

  test(`${town}：道の端までの距離は、大通りの外ではどの道も幅5mとして測った距離と同じ`, () => {
    for (const area of world.areas) {
      const wide = area.roads.filter((road) => BOULEVARD.includes(nameOf(road)) && area.id === "meadow");
      for (let x = -area.half; x <= area.half; x += 1.3) {
        for (let z = -area.half; z <= area.half; z += 1.3) {
          const p = { x: area.center.x + x, z: area.center.z + z };
          const plain = area.distanceToRoad(p) - ROAD_WIDTH / 2;
          const toWide = Math.min(...wide.map(({ points }) => distanceToLine(p, points))) - 5;
          assert.ok(Math.abs(area.roadGap(p) - Math.min(plain, toWide)) < 1e-9, `${area.id} ${p.x},${p.z}`);
        }
      }
    }
  });

  test(`${town}：大通りは中心から5mまでが道の上になる`, () => {
    const { from } = RESERVED.boulevard;
    for (const [across, gap] of [[0, -5], [4, -1], [-4, -1], [6, 1]]) {
      assert.ok(Math.abs(meadow.roadGap({ x: -20, z: from.z + across }) - gap) < 1e-9, `${across}`);
    }
  });

  test(`${town}：大通りを広げても、草原の固い物と駐車場所は道にかからない`, () => {
    for (const o of meadow.obstacles.filter((o) => "r" in o)) assert.ok(meadow.roadGap(o) > o.r, JSON.stringify(o));
    for (const spot of meadow.parking) assert.ok(meadow.roadGap(spot) > 0, JSON.stringify(spot));
  });

  test(`${town}：街並みの固い物は、真ん中の町、道、通路の道をふさがない`, () => {
    const { houses, props, solids } = meadow.outskirts;
    for (const mark of [...houses, ...props]) {
      assert.ok(Math.max(Math.abs(mark.x), Math.abs(mark.z)) > HALF_SIZE - 3, JSON.stringify(mark));
    }
    for (const o of solids) {
      assert.ok(meadow.roadGap(o) > o.r, JSON.stringify(o));
      for (const line of meadow.passages) assert.ok(distanceToLine(o, line) > PASSAGE_ROAD_HALF + o.r, JSON.stringify(o));
    }
  });

  test(`${town}：街並みに、体が挟まって動けなくなる狭いすき間は無い`, () => {
    const circles = meadow.obstacles.filter((o) => "r" in o);
    for (const a of meadow.outskirts.solids) {
      for (const b of circles) {
        const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
        assert.ok(gap <= 0 || gap > BODY_RADIUS * 2, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
      }
    }
  });

  test(`${town}：住宅地、公園、水辺、畑のどの地区にも、建物か置物と、木、花、街灯、歩く住人の道がある`, () => {
    const { districts, houses, props, ponds, trees, flowers, lamps } = meadow.outskirts;
    for (const { id, name } of districts) {
      const inside = (list) => list.filter((p) => districtOf(p) === id);
      assert.ok(inside([...houses, ...props, ...ponds]).length >= 4, name);
      for (const list of [trees, flowers]) assert.ok(inside(list).length >= 8, name);
      assert.ok(inside(lamps).length >= 3, name);
      assert.ok(meadow.circuits.slice(before.circuits.length).some(({ points }) => districtOf(points[0]) === id), name);
    }
  });

  test(`${town}：外側のどこに立っても、14m以内に何かがある`, () => {
    const { solids, flowers, fields } = meadow.outskirts;
    const things = [...solids, ...flowers, ...meadow.outskirts.lots, ...fields].map((o) => ("r" in o || !("minX" in o) ? o
      : { x: (o.minX + o.maxX) / 2, z: (o.minZ + o.maxZ) / 2 }));
    for (let x = -50; x <= 50; x += 4) {
      for (let z = -50; z <= 50; z += 4) {
        if (Math.max(Math.abs(x), Math.abs(z)) < HALF_SIZE || (x ** 4 + z ** 4) ** 0.25 > half - 5) continue;
        assert.ok(things.some((o) => Math.hypot(o.x - x, o.z - z) < 14), `(${x}, ${z})`);
      }
    }
  });

  test(`${town}：路地、バス停、大通りに空けた場所には固い物が無く、展望台の場所には塔だけがあり、空けた場所と商店街を道が横切らない`, () => {
    const { shopping, tower, alleys, busStops, boulevard } = RESERVED;
    // 路地は塀だけを建てる所になった。塀の位置と通れる幅は nooks.test.js が調べる
    const circles = meadow.obstacles.filter((o) => "r" in o && o.kind !== "hedge");
    const gapToRect = (o, b) => Math.hypot(Math.max(b.minX - o.x, 0, o.x - b.maxX), Math.max(b.minZ - o.z, 0, o.z - b.maxZ)) - o.r;
    for (const o of circles) {
      for (const box of Object.values(alleys)) assert.ok(gapToRect(o, box) > 0, JSON.stringify({ o, box }));
      const gap = Math.hypot(o.x - tower.x, o.z - tower.z);
      assert.ok(gap === 0 ? o.r === BASE_RADIUS : gap - o.r > tower.r, JSON.stringify(o));
      assert.ok(distanceToLine(o, [boulevard.from, boulevard.to]) - o.r > boulevard.halfWidth, JSON.stringify(o));
    }
    for (const box of [shopping, ...Object.values(alleys)]) {
      for (let x = box.minX; x <= box.maxX; x += 0.5) {
        for (let z = box.minZ; z <= box.maxZ; z += 0.5) assert.ok(meadow.roadGap({ x, z }) > 0, `道 ${x},${z}`);
      }
    }
    assert.ok(busStops.length >= 4 && busStops.length <= 6);
    for (const stop of busStops) {
      assert.ok(meadow.roadGap(stop) > 1, stop.id);
      for (const o of meadow.obstacles.filter((o) => "r" in o)) assert.ok(Math.hypot(o.x - stop.x, o.z - stop.z) - o.r > 1.3, stop.id);
    }
    assert.deepEqual(Object.keys(alleys).sort(), meadow.outskirts.districts.map(({ id }) => id).sort());
  });

  test(`${town}：歩いて、空けた場所とどの地区の住人の道へも行ける`, () => {
    const { shopping, tower, alleys, busStops } = RESERVED;
    const middle = (b) => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 });
    const spots = [middle(shopping), doorOf(tower), ...Object.values(alleys).map(middle), ...busStops,
      ...meadow.circuits.map(({ points }) => points[0])];
    const reached = walkable(world.areas.flatMap((area) => area.obstacles), world.bounds);
    for (const spot of spots) assert.ok(reached.has(spot), `${spot.x}, ${spot.z}`);
  });

  test(`${town}：足した道と目印は、真ん中の押せる物に重ならない`, () => {
    const outside = meadow.obstacles.filter((o) => "r" in o && Math.max(Math.abs(o.x), Math.abs(o.z)) > HALF_SIZE - 1);
    for (const p of LOOSE_PLACES.meadow) {
      assert.ok(meadow.roadGap(p) > SET_RADIUS, `道 ${p.set}`);
      for (const o of outside) assert.ok(Math.hypot(o.x - p.x, o.z - p.z) > o.r + SET_RADIUS, `${p.set} ${JSON.stringify(o)}`);
    }
  });

  test(`${town}：4つのエリアへの広い通路は、車線の幅いっぱいを車で通れる`, () => {
    const obstacles = world.areas.flatMap((area) => area.obstacles);
    for (const area of world.areas.slice(1)) {
      const { x, z } = SIDES[area.side];
      // 草原の外周の道から、となりのエリアの手前まで
      for (let along = half - 14; along <= half + PASSAGE_LENGTH; along += 1) {
        for (const lateral of [-1.25, 0, 1.25]) {
          const p = outward(area.side, along, lateral);
          const q = resolvePosition(p, obstacles, world.bounds, CAR_RADIUS);
          assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-9, `${area.id} ${x * along || p.x}, ${z * along || p.z}`);
        }
      }
    }
  });

  test(`${town}：中央から歩いて、4つのエリアへは行けるが、船着き場のほかは囲いの外へ出られない`, () => {
    const reached = walkable(world.areas.flatMap((area) => area.obstacles), world.bounds);
    for (const area of world.areas.slice(1)) assert.ok(reached.has(area.center) || reached.some((p) => world.areaAt(p) === area), area.id);
    // 草原の囲いの茂みの外に立てるのは、通路の両脇の茂みの間だけ
    const escaped = reached.all.filter((p) => world.areaAt(p) === meadow && (p.x ** 4 + p.z ** 4) ** 0.25 > half - 1.5
      && meadow.passages.every((line) => distanceToLine(p, line) > PASSAGE_HALF)
      && world.landings.every(({ from }) => Math.hypot(p.x - from.x, p.z - from.z) > 5));
    assert.deepEqual(escaped, []);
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
