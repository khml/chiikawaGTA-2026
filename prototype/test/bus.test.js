import assert from "node:assert/strict";
import { test } from "node:test";
import { meadow } from "../src/areas/meadow/area.ts";
import { BUS_ROUTE, stopSolids } from "../src/areas/meadow/bus.ts";
import { alightSpots, Bus, BUS_SPEED, createPassengers, loopLine, STOP_DWELL, stepPassengers, stopLines } from "../src/bus.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { Traffic } from "../src/traffic.ts";
import { carCircles } from "../src/vehicle.ts";

const DT = 1 / 60;
const stops = meadow.outskirts.reserved.busStops;
const walls = [...meadow.solids, ...stopSolids(stops)];

function town({ cars = meadow.traffic, seed = 7 } = {}) {
  const traffic = new Traffic(meadow, cars, seed);
  const bus = new Bus(loopLine(traffic.lanes, traffic.paths, BUS_ROUTE), stops);
  const lines = stopLines(bus.line, traffic.lanes, BUS_ROUTE);
  const signals = () => lines.map(({ at, lane }) => ({ at, light: traffic.lightFor(lane) }));
  const road = (things = []) => ({ cars: traffic.circles, things, walls, signals: signals() });
  bus.warp(0, road());
  return { traffic, bus, road };
}

/** seconds 秒進め、バスの出来事を返す。 */
function run(bus, road, seconds, seen = () => false) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    const event = bus.update(DT, road(), seen);
    if (event) events.push({ event, at: bus.at, time: t });
  }
  return events;
}

const empty = () => ({ cars: [], things: [], walls });
const emptyBus = () => new Bus(town().bus.line, stops);
const arrivals = (events) => events.filter(({ event }) => event === "arrived");
const overlap = (a, b) => Math.min(...a.flatMap((p) => b.map((q) => Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r)));

test("バスは5つの停留所を、大通りから時計回りの順に回り続ける", () => {
  const visited = arrivals(run(emptyBus(), empty, 300)).map(({ at }) => stops[at].id);
  assert.deepEqual(visited.slice(0, 6), ["houses", "shopping", "water", "park", "boulevard", "houses"]);
});

test("停留所では、乗り降りできる時間だけ止まってから走り出す", () => {
  const events = run(emptyBus(), empty, 60);
  assert.equal(events[0].event, "departed");
  assert.ok(Math.abs(events[0].time - STOP_DWELL) < 0.1);
  assert.equal(events[1].event, "arrived");
  assert.equal(events[2].event, "departed");
  assert.ok(Math.abs(events[2].time - events[1].time - STOP_DWELL) < 0.1);
});

test("待っている停留所に出る時間は、実際に来るまでの時間と合う", () => {
  for (let stop = 1; stop < stops.length; stop++) {
    const bus = emptyBus();
    const told = bus.eta(stop);
    const took = arrivals(run(bus, empty, 200)).find(({ at }) => at === stop).time;
    assert.ok(Math.abs(told - took) < 4, `${stops[stop].id}: ${told} と ${took}`);
  }
});

test("走る道には、家や街灯などの動かない物がない", () => {
  const bus = emptyBus();
  for (let d = 0; d < bus.line.length; d += 0.5) {
    for (const c of bus.circles(bus.pose(d))) {
      const p = resolvePosition(c, walls, 1000, c.r);
      assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < 1e-6, `${c.x}, ${c.z}`);
    }
  }
});

for (const [name, offset] of [["道の真ん中に", 0], ["路肩寄りに", 0.8]]) {
  test(`車線の${name}停められた車は、ぶつからずによけて先へ進む`, () => {
    const bus = emptyBus();
    const at = bus.line.length * 0.05;
    const { x, z, heading } = bus.pose(at);
    const parked = carCircles({ x: x + Math.cos(heading) * offset, z: z - Math.sin(heading) * offset, heading });
    let nearest = Infinity;
    const events = run(bus, () => {
      nearest = Math.min(nearest, overlap(bus.circles(), parked));
      return { cars: [], things: parked, walls };
    }, 80);
    assert.ok(arrivals(events).some(({ at }) => at === 1));
    assert.ok(!events.some(({ event }) => event === "skipped"));
    assert.ok(nearest > -0.05, `${nearest}`);
  });
}

test("よけられないほど道がふさがると止まり、空くとまた走り出す", () => {
  const bus = emptyBus();
  const { x, z } = bus.pose(20);
  const crowd = Array.from({ length: 13 }, (_, i) => ({ x, z: z + i - 6, r: 0.6 }));
  run(bus, () => ({ cars: [], things: crowd, walls }), 20, () => true);
  assert.equal(bus.speed, 0);
  assert.ok(overlap(bus.circles(), crowd) > 0);
  assert.ok(arrivals(run(bus, empty, 40)).length > 0);
});

test("道がふさがったままでも、いつまでも立ち往生せず、空いた所から走り直す", () => {
  const bus = emptyBus();
  const { x, z } = bus.pose(20);
  const crowd = Array.from({ length: 13 }, (_, i) => ({ x, z: z + i - 6, r: 0.6 }));
  const events = run(bus, () => ({ cars: [], things: crowd, walls }), 90, () => true);
  assert.ok(events.some(({ event }) => event === "skipped"));
  assert.ok(arrivals(events).length > 0);
});

test("ぶつけられると少し止まってから、また走り出す", () => {
  const bus = emptyBus();
  run(bus, empty, STOP_DWELL + 3);
  bus.bump();
  const before = bus.distance;
  run(bus, empty, 1);
  assert.equal(bus.distance, before);
  run(bus, empty, 3);
  assert.ok(bus.distance > before + BUS_SPEED);
});

for (const [cars, seed] of [[meadow.traffic, 7], [meadow.traffic, 1], [10, 9]]) {
  test(`町の車${cars}台と30分走っても、バスも町の車も動き続け、重ならない（種${seed}）`, () => {
    const { traffic, bus, road } = town({ cars, seed });
    const halted = new Array(cars).fill(0);
    let longest = 0;
    let arrived = 0;
    let since = 0;
    let slowest = 0;
    let nearest = Infinity;
    for (let k = 0; k < 1800 / DT; k++) {
      // 車も見えていることにして、作り直しや先送りに頼れない条件にする
      traffic.update(DT, bus.circles(), { x: 0, z: 0 }, walls, meadow.half * 2, () => true);
      since += DT;
      if (bus.update(DT, road(), () => true) === "arrived") {
        arrived++;
        slowest = Math.max(slowest, since);
        since = 0;
      }
      traffic.cars.forEach((car, i) => {
        halted[i] = car.speed < 0.05 ? halted[i] + DT : 0;
        longest = Math.max(longest, halted[i]);
      });
      if (k % 6 === 0) nearest = Math.min(nearest, overlap(bus.circles(), traffic.circles));
    }
    assert.ok(arrived > 60 && slowest < 60 && since < 60, `到着${arrived} 最長${slowest}`);
    assert.ok(longest < 30, `町の車が${longest}秒止まった`);
    assert.ok(nearest > -0.2, `${nearest}`);
  });
}

/** 1つ目の信号が light のままの道を、信号の10m手前から走る。 */
function approachSignal(light, seconds, things = []) {
  const { bus, traffic } = town();
  const [{ at }] = stopLines(bus.line, traffic.lanes, BUS_ROUTE).sort((a, b) => b.at - a.at);
  bus.at = null;
  bus.next = 1;
  bus.distance = at - 10;
  let farthest = 0;
  let back = 0;
  run(bus, () => {
    const past = ((bus.distance - at + bus.line.length * 1.5) % bus.line.length) - bus.line.length / 2;
    farthest = Math.max(farthest, 10 + past);
    back = Math.max(back, farthest - (10 + past));
    return { cars: [], things: things.flatMap((d) => carCircles(bus.pose(at + d))), walls, signals: [{ at, light: light(past) }] };
  }, seconds);
  return { past: farthest - 10, back, bus };
}

test("バスは赤の間、停止線の手前で、下がりも先送りもせずに待つ", () => {
  const { past, back, bus } = approachSignal(() => "red", 60);
  assert.ok(past < 0.05 && past > -0.5, `停止線から${past}`);
  assert.equal(back, 0);
  assert.equal(bus.stalled, 0);
});

test("バスは青なら止まらずに渡る", () => {
  assert.ok(approachSignal(() => "green", 8).past > 10);
});

test("黄に変わったとき、バスは止まれる所なら止まり、止まりきれない所なら渡りきる", () => {
  const turnsYellowAt = (distance) => approachSignal((past) => (past < -distance ? "green" : "yellow"), 12).past;
  assert.ok(turnsYellowAt(3) < 0.05);
  assert.ok(turnsYellowAt(0.3) > 10);
});

test("渡った先がふさがっていれば、バスは青でも停止線で待ち、長く空かなければ渡り始める", () => {
  assert.ok(approachSignal(() => "green", 12, [13]).past < 0.05);
  assert.ok(approachSignal(() => "green", 30, [13]).past > 3);
});

test("早送りすると、選んだ停留所に停車する", () => {
  const bus = emptyBus();
  assert.equal(bus.warp(3, empty()), true);
  assert.equal(bus.at, 3);
  assert.equal(bus.next, 4);
});

test("早送り先がふさがっていると、手前の空いた所からその停留所へ向かう", () => {
  const bus = emptyBus();
  const car = carCircles(bus.pose(bus.marks[3]));
  assert.equal(bus.warp(3, { cars: car, things: [], walls }), false);
  assert.equal(bus.at, null);
  assert.equal(bus.next, 3);
  assert.ok(overlap(bus.circles(), car) > 0);
});

test("停留所に置く物は、ほかの受け持ちの場所と大通りにはみ出ない", () => {
  const { shopping, boulevard, tower, alleys } = meadow.outskirts.reserved;
  for (const { x, z, r } of stopSolids(stops)) {
    for (const box of [shopping, ...Object.values(alleys)]) {
      assert.ok(Math.hypot(Math.max(box.minX - x, 0, x - box.maxX), Math.max(box.minZ - z, 0, z - box.maxZ)) >= r - 0.05, `${x}, ${z}`);
    }
    assert.ok(Math.abs(z - boulevard.from.z) > boulevard.halfWidth || x < boulevard.from.x || x > boulevard.to.x, `${x}, ${z}`);
    assert.ok(Math.hypot(x - tower.x, z - tower.z) > tower.r + r, `${x}, ${z}`);
  }
});

test("どの停留所で降りても、4人は停留所のそばの、物と池とバスのない所に出る", () => {
  const bus = emptyBus();
  for (const [i, stop] of stops.entries()) {
    bus.warp(i, empty());
    const spots = alightSpots(bus, bus.pose(), stop, 4, { walls, others: [], bounds: meadow.half });
    for (const [k, spot] of spots.entries()) {
      const others = spots.filter((_, j) => j !== k).map((p) => ({ ...p, r: 0.3 }));
      const free = resolvePosition(spot, [...walls, ...bus.circles(), ...others], meadow.half, BODY_RADIUS);
      assert.ok(Math.hypot(free.x - spot.x, free.z - spot.z) < 0.01, `${stop.id} ${k}`);
      assert.ok(Math.hypot(spot.x - stop.x, spot.z - stop.z) < 2.5, `${stop.id} ${k}`);
      assert.ok(meadow.ponds.every((p) => Math.hypot((spot.x - p.x) / p.rx, (spot.z - p.z) / p.rz) > 1), `${stop.id} ${k}`);
    }
  }
});

test("住人は停留所で乗り、2つ先の停留所で降りて、やがて別の停留所で待つ", () => {
  const passengers = createPassengers(5, 1);
  const [p] = passengers;
  stepPassengers(passengers, DT, p.stop, 5);
  assert.deepEqual([p.state, p.stop], ["riding", 3]);
  stepPassengers(passengers, DT, 2, 5);
  assert.equal(p.state, "riding");
  stepPassengers(passengers, DT, 3, 5);
  assert.equal(p.state, "leaving");
  stepPassengers(passengers, 10, null, 5);
  assert.deepEqual([p.state, p.stop], ["waiting", 4]);
});
