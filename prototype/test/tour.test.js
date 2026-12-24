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
import { alightSpots, Bus, BUS_RADIUS, loopLine, stopLines } from "../src/bus.ts";
import { headingOn, pointOn } from "../src/layout.ts";
import { HUB_RING, TOUR_SPEED, tourLine, tourStops } from "../src/tour.ts";
import { Traffic } from "../src/traffic.ts";
import { forwardOf } from "../src/vehicle.ts";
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

for (const seed of [7, 1]) {
  test(`5つの町の車、草原のバスと一緒に30分走っても、どれも止まったままにならない（種${seed}）`, () => {
    const areas = world.areas.filter(({ id }) => ["meadow", "field", "festival", "beach", "forest"].includes(id));
    const traffics = areas.map((area) => new Traffic(area, area.traffic, seed));
    const [town] = traffics;
    const loopStops = meadow.outskirts.reserved.busStops;
    const loop = new Bus(loopLine(town.lanes, town.paths, BUS_ROUTE), loopStops);
    const tour = new Bus(line, stops, 1, TOUR_SPEED);
    const walls = [...obstacles, ...stopSolids(stops), ...stopSolids(loopStops)];
    const signalsOf = (bus, names) => {
      const lines = stopLines(bus.line, town.lanes, names);
      return () => lines.map(({ at, lane }) => ({ at, light: town.lightFor(lane) }));
    };
    const runs = [[tour, signalsOf(tour, HUB_RING.slice(0, -1)), loop], [loop, signalsOf(loop, BUS_ROUTE), tour]]
      .map(([bus, signals, other]) => ({ bus, signals, other, arrived: 0, since: 0, slowest: 0, skipped: 0 }));
    for (const { bus } of runs) bus.warp(bus.at, { cars: traffics.flatMap((t) => t.circles), things: [], walls });
    const halted = traffics.map(({ cars }) => cars.map(() => 0));
    let longest = 0;
    const DT = 1 / 30;
    for (let k = 0; k < 1800 / DT; k++) {
      const buses = [...loop.circles(), ...tour.circles()];
      traffics.forEach((traffic, t) => {
        traffic.update(DT, buses, { x: 0, z: 0 }, areas[t].obstacles, 1000, () => true);
        traffic.cars.forEach((car, i) => {
          halted[t][i] = car.speed < 0.05 ? halted[t][i] + DT : 0;
          longest = Math.max(longest, halted[t][i]);
        });
      });
      const cars = traffics.flatMap((t) => t.circles);
      for (const run of runs) {
        run.since += DT;
        // 見えていることにして、先送りに頼りにくい条件にする
        const event = run.bus.update(DT, { cars: [...cars, ...run.other.circles()], things: [], walls, signals: run.signals() }, () => true);
        if (event === "skipped") run.skipped++;
        if (event !== "arrived") continue;
        run.slowest = Math.max(run.slowest, run.since);
        Object.assign(run, { arrived: run.arrived + 1, since: 0 });
      }
    }
    const [rides, loops] = runs;
    const words = JSON.stringify(runs.map(({ arrived, slowest, since, skipped }) => ({ arrived, slowest, since, skipped })));
    assert.ok(rides.arrived >= 24 && rides.slowest < 150 && rides.since < 150, words);
    assert.ok(loops.arrived > 55 && loops.slowest < 75 && loops.since < 75, words);
    assert.ok(longest < 40, `町の車が${longest}秒止まった`);
  });
}
