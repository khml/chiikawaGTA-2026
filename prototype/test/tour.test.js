import assert from "node:assert/strict";
import { test } from "node:test";
import { beach } from "../src/areas/beach/area.ts";
import { festival } from "../src/areas/festival/area.ts";
import { fieldArea } from "../src/areas/field/area.ts";
import { forest } from "../src/areas/forest/area.ts";
import { meadow } from "../src/areas/meadow/area.ts";
import { BUS_ROUTE, stopSolids } from "../src/areas/meadow/bus.ts";
import { mountain } from "../src/areas/mountain/area.ts";
import { village } from "../src/areas/village/area.ts";
import { alightSpots, Bus, BUS_RADIUS, loopLine, stopLines, trafficNear } from "../src/bus.ts";
import { distanceToLine, headingOn, PASSAGE_ROAD_HALF, passageHalfAt, pointOn } from "../src/layout.ts";
import { HUB_RING, TOUR_SPEED, tourLine, tourStops } from "../src/tour.ts";
import { Traffic } from "../src/traffic.ts";
import { CAR_RADIUS, carCircles, forwardOf } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld([meadow, fieldArea, forest, beach, festival, village, mountain]);
const line = tourLine(world.areas);
const stops = tourStops(world.areas);
const obstacles = world.areas.flatMap((area) => area.obstacles);
const gapTo = (o, p) => ("r" in o ? Math.hypot(o.x - p.x, o.z - p.z) - o.r
  : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

test("草原と、となりの4つの町のすべてに乗り場がある", () => {
  assert.deepEqual(new Set(stops.map((stop) => world.areaAt(stop).id)), new Set(["meadow", "field", "festival", "beach", "forest"]));
});

test("乗り場に書いた町は、乗り場のある場所の町と同じ", () => {
  for (const stop of stops) assert.equal(stop.town, world.areaAt(stop).id, stop.id);
});

test("となりの町が1つでも無い世界では、町めぐりバスを走らせない", () => {
  assert.equal(tourLine(createWorld([meadow, fieldArea, forest, beach]).areas), null);
});

test("バスの通り道に、固い物が無い", () => {
  for (let d = 0; d < line.length; d += 0.5) {
    const [p, f] = [pointOn(line, d), forwardOf(headingOn(line, d))];
    for (const along of [-1.1, 0, 1.1]) {
      const q = { x: p.x + f.x * along, z: p.z + f.z * along };
      const hit = obstacles.find((o) => gapTo(o, q) < BUS_RADIUS);
      assert.equal(hit, undefined, `${d}m ${hit?.id}`);
    }
  }
});

test("線は途切れず、急に折り返さない", () => {
  for (let k = 1; k < line.points.length; k++) assert.ok(line.lengths[k] - line.lengths[k - 1] < 1.5, `${line.lengths[k]}m`);
  for (let d = 0; d < line.length - 1; d += 0.5) {
    const turn = Math.abs(headingOn(line, d + 1) - headingOn(line, d)) % (Math.PI * 2);
    assert.ok(Math.min(turn, Math.PI * 2 - turn) < 1, `${d}m`);
  }
});

// 草原の分かれ目から、となりの町までの道
const passagesOfTour = ["field", "festival", "beach", "forest"].map((id) => {
  const town = world.areas.find((area) => area.id === id);
  const [center] = town.passages;
  const axis = Math.abs(town.center.x) > Math.abs(town.center.z) ? "x" : "z";
  const beyondGate = (p) => (p[axis] - center[0][axis]) * Math.sign(town.center[axis]) >= 0;
  return { id, center, halfAt: (p) => (beyondGate(p) ? passageHalfAt(town, { x: p.x - town.center.x, z: p.z - town.center.z }) : 0) };
});

for (const { id, center, halfAt } of passagesOfTour) {
  test(`${id}への広い通路では、行きも帰りも、道の真ん中を走る車とバスが重ならない`, () => {
    const bus = new Bus(line, stops, 0, TOUR_SPEED);
    const sides = new Set();
    // 余裕が数cmなので、向きの取り方も刻みも、本物のバスの体に合わせる
    for (let d = 0; d < line.length; d += 0.05) {
      for (const body of bus.circles(bus.pose(d))) {
        const gap = distanceToLine(body, center);
        if (gap > PASSAGE_ROAD_HALF || halfAt(body) < PASSAGE_ROAD_HALF) continue;
        sides.add(Math.sign((body.x - center[0].x) * (center.at(-1).z - center[0].z) - (body.z - center[0].z) * (center.at(-1).x - center[0].x)));
        assert.ok(gap > BUS_RADIUS + CAR_RADIUS, `${d}m ${gap}`);
      }
    }
    assert.equal(sides.size, 2);
  });
}

test("通路の道が町の道の幅に戻った所では、バスも町の車と同じ、中心から1.25mの所を走る", () => {
  for (const { id, center, halfAt } of passagesOfTour) {
    const inside = center.slice(0, -2).filter((p) => halfAt(p) === 2.5).map((p) => Math.min(...line.points.map((q) => Math.hypot(p.x - q.x, p.z - q.z))));
    assert.ok(inside.length > 1, id);
    for (const gap of inside) assert.ok(Math.abs(gap - 1.25) < 0.05, `${id} ${gap}`);
  }
});

test("海辺の入口で町の車と斜めに並んで止まっても、バスは深くかすらずに下がって道を空ける", () => {
  const { center } = world.areas.find(({ id }) => id === "beach");
  const cars = carCircles({ x: center.x - 1.2, z: center.z - 21.2, heading: 1.01 });
  const bus = new Bus(line, stops, 2, TOUR_SPEED);
  while (Math.hypot(bus.pose().x - center.x - 0.87, bus.pose().z - center.z + 21.63) > 0.1) bus.distance += 0.02;
  Object.assign(bus, { at: null, next: 3 });
  const from = bus.distance;
  let [furthest, deepest] = [0, 0];
  for (let k = 0; k < 9 * 30; k++) {
    bus.update(1 / 30, { cars, things: [], walls: obstacles });
    furthest = Math.max(furthest, from - bus.distance);
    for (const b of bus.circles()) for (const c of cars) deepest = Math.max(deepest, b.r + c.r - Math.hypot(b.x - c.x, b.z - c.z));
  }
  assert.ok(furthest > 3, `${furthest}m`);
  assert.ok(deepest < 0.15, `${deepest}m`);
});

test("乗り場の標識と長いすは、固い物、道、依頼の場所、駐車場に重ならない", () => {
  const spots = world.areas.flatMap(({ missions, parking }) => [...missions.flatMap((m) => [m.start, ...m.stages.flatMap((s) => s.targets)]), ...parking]);
  for (const solid of stopSolids(stops)) {
    assert.ok(obstacles.every((o) => gapTo(o, solid) > solid.r + 0.3));
    assert.ok(world.areaAt(solid).roadGap(solid) > solid.r);
    assert.ok(spots.every((p) => Math.hypot(p.x - solid.x, p.z - solid.z) > solid.r + 1.5));
  }
});

test("どの乗り場でも、4人が別々の空いた所へ降りられる", () => {
  const walls = [...obstacles, ...stopSolids(stops)];
  stops.forEach((stop, i) => {
    const bus = new Bus(line, stops, i, TOUR_SPEED);
    const spots = alightSpots(bus, bus.pose(), stop, 4, { walls, others: [], bounds: world.bounds });
    assert.equal(new Set(spots.map(({ x, z }) => `${x},${z}`)).size, 4);
    for (const p of spots) assert.ok(walls.every((o) => gapTo(o, p) > 0.3) && Math.hypot(p.x - stop.x, p.z - stop.z) < 5, stop.name);
  });
});

const TOWNS = ["beach", "forest", "meadow", "field", "festival"];
const centerOf = (id) => world.areas.find((area) => area.id === id).center;
const PLACES = {
  // 5つの町を一度に動かして、車がいちばん多い条件にする
  すべての町が動いている間: null,
  草原にいる間: () => centerOf("meadow"),
  海辺にいる間: () => centerOf("beach"),
  "2分ごとに町を移る間": (seconds) => centerOf(TOWNS[Math.floor(seconds / 120) % TOWNS.length]),
  町めぐりバスに乗っている間: (seconds, tour) => tour.pose(),
};

for (const [words, placeOf] of Object.entries(PLACES)) for (const seed of [7, 1]) {
  test(`${words}に30分走っても、2台のバスも町の車も、止まったままにならない（種${seed}）`, () => {
    const towns = world.areas.filter(({ id }) => TOWNS.includes(id)).map((area) => ({ area, traffic: new Traffic(area, area.traffic, seed) }));
    const [meadowTown] = towns;
    const loopStops = meadow.outskirts.reserved.busStops;
    const loop = new Bus(loopLine(meadowTown.traffic.lanes, meadowTown.traffic.paths, BUS_ROUTE), loopStops);
    const tour = new Bus(line, stops, 1, TOUR_SPEED);
    const walls = [...obstacles, ...stopSolids(stops), ...stopSolids(loopStops)];
    const linesOf = (bus, names) => stopLines(bus.line, meadowTown.traffic.lanes, names);
    const runs = [{ bus: tour, lines: linesOf(tour, HUB_RING.slice(0, -1)), other: loop }, { bus: loop, lines: linesOf(loop, BUS_ROUTE), other: tour }]
      .map((run) => ({ ...run, live: 0, arrived: 0, stuck: 0, longest: 0, skipped: 0 }));
    for (const { bus } of runs) bus.warp(bus.at, { cars: towns.flatMap(({ traffic }) => traffic.circles), things: [], walls });
    const halted = towns.map(({ traffic }) => traffic.cars.map(() => 0));
    let carHalted = 0;
    const DT = 1 / 30;
    for (let k = 0; k < 1800 / DT; k++) {
      const areas = placeOf && world.near(placeOf(k * DT, tour));
      const near = areas ? towns.filter(({ area }) => areas.includes(area)) : towns;
      const buses = [...loop.circles(), ...tour.circles()];
      towns.forEach((town, t) => {
        if (!near.includes(town)) return halted[t].fill(0);
        // 見えていることにして、作り直しや先送りに頼りにくい条件にする
        town.traffic.update(DT, buses, { x: 0, z: 0 }, town.area.obstacles, 1000, () => true);
        town.traffic.cars.forEach((car, i) => {
          halted[t][i] = car.speed < 0.05 ? halted[t][i] + DT : 0;
          carHalted = Math.max(carHalted, halted[t][i]);
        });
      });
      for (const run of runs) {
        const { bus, lines, other } = run;
        if (bus === loop && !near.includes(meadowTown)) continue;
        const road = { ...trafficNear(near, meadowTown, lines, other.circles()), things: [], walls };
        const event = bus.update(DT, road, () => true);
        run.live += DT;
        if (event === "arrived") run.arrived++;
        if (event === "skipped") run.skipped++;
        const waiting = bus.at !== null || bus.speed >= 0.05;
        run.stuck = waiting ? 0 : run.stuck + DT;
        run.longest = Math.max(run.longest, run.stuck);
      }
    }
    const report = JSON.stringify(runs.map(({ live, arrived, longest, skipped }) => ({ live, arrived, longest, skipped })));
    // 赤信号と、先が空くのを待つ時間を合わせても、これより長くは止まらない
    for (const { longest, skipped } of runs) assert.ok(longest < 40 && skipped === 0, report);
    assert.ok(runs[0].arrived >= 24, report);
    assert.ok(runs[1].arrived >= runs[1].live / 1800 * 55 - 2, report);
    assert.ok(carHalted < 40, `町の車が${carHalted}秒止まった ${report}`);
  });
}
