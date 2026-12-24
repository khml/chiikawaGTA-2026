import assert from "node:assert/strict";
import { test } from "node:test";
import { meadow } from "../src/areas/meadow/area.js";
import { BUS_ROUTE, stopSolids } from "../src/areas/meadow/bus.js";
import { Bus, loopLine, stopLines } from "../src/bus.ts";
import { createWalkers, stepWalkers, walkerCircles } from "../src/crossing.ts";
import { CYCLE_SECONDS, greenLeft, lightsAt } from "../src/signals.ts";
import { Traffic } from "../src/traffic.ts";

const DT = 1 / 60;
const APPROACHES = ["main", "side"];
const times = Array.from({ length: Math.round(CYCLE_SECONDS * 2 / DT) }, (_, i) => i * DT);

test("片方が青か黄の間、もう片方は必ず赤", () => {
  for (const time of times) assert.ok(APPROACHES.some((a) => lightsAt(time)[a] === "red"), `${time}`);
});

test("どちらの向きも、青、黄、赤の順に変わり、どの色も1周に1度ずつ来る", () => {
  for (const approach of APPROACHES) {
    const colors = times.map((time) => lightsAt(time)[approach]);
    const changes = colors.filter((color, i) => i && color !== colors[i - 1]);
    const after = { green: "yellow", yellow: "red", red: "green" };
    changes.slice(1).forEach((color, i) => assert.equal(color, after[changes[i]]));
    assert.deepEqual(new Set(colors), new Set(["green", "yellow", "red"]));
    assert.ok(changes.length <= 6);
  }
});

test("片方が赤になってから、もう片方が青になるまで、両方赤の間がある", () => {
  times.slice(1).forEach((time, i) => {
    const turned = APPROACHES.find((a) => lightsAt(time)[a] === "green" && lightsAt(times[i])[a] !== "green");
    if (turned) for (const a of APPROACHES) assert.equal(lightsAt(time - 0.9)[a], "red");
  });
});

test("青の残りの秒数は、青の間だけ減っていき、0になると青が終わる", () => {
  for (const time of times) {
    for (const a of APPROACHES) {
      const left = greenLeft(time, a);
      assert.equal(left > 0, lightsAt(time)[a] === "green", `${time}`);
      if (left > DT) assert.ok(Math.abs(greenLeft(time + DT, a) - (left - DT)) < 1e-6, `${time}`);
      if (left > 0) assert.notEqual(lightsAt(time + left + 1e-6)[a], "green", `${time}`);
    }
  }
});

// 30分の組は全部で数十秒かかるので、ふだんは短い組だけにする。LONG=1 で全部を流す
const LONG = !!process.env.LONG;
const minutes = LONG ? 30 : 10;
const cases = LONG
  ? [6, 10].flatMap((cars) => [1, 7, 42].flatMap((seed) => [false, true].map((withBus) => ({ cars, seed, withBus }))))
  : [{ cars: 10, seed: 1, withBus: false }, { cars: 10, seed: 7, withBus: true }];

const stops = meadow.outskirts.reserved.busStops;
const walls = [...meadow.solids, ...stopSolids(stops)];
const inJunction = (p) => meadow.signals.some((id) => Math.hypot(p.x - meadow.nodes[id].x, p.z - meadow.nodes[id].z) < 5);

for (const { cars, seed, withBus, withWalkers } of cases.flatMap((c) => [false, true].map((withWalkers) => ({ ...c, withWalkers })))) {
  test(`${minutes}分走っても、${cars}台${withBus ? "とバス" : ""}は信号${withWalkers ? "と渡る住人" : ""}を守り、どの向きへも流れ続ける（種${seed}）`, (t) => {
    const traffic = new Traffic(meadow, cars, seed);
    const line = loopLine(traffic.lanes, traffic.paths, BUS_ROUTE);
    const lines = stopLines(line, traffic.lanes, BUS_ROUTE);
    const bus = withBus && new Bus(line, stops);
    const road = () => ({ cars: traffic.circles, things: [], walls, signals: lines.map(({ at, lane }) => ({ at, light: traffic.lightFor(lane) })) });
    if (bus) bus.warp(0, road());
    const walkers = withWalkers ? createWalkers(meadow.nodes.north) : [];
    // 曲がる車が渡る住人を待つと、交差点の中で短く止まる
    const blocking = traffic.cars.map(() => 0);
    const crossed = walkers.map(() => 0);
    const halted = traffic.cars.map(() => 0);
    const travelled = traffic.cars.map(() => 0);
    const passed = new Set();
    let last = traffic.cars.map(({ x, z, route: [lane] }) => ({ x, z, lane, beyond: -1 }));
    let longest = 0;
    let [arrived, since, slowest] = [0, 0, 0];
    for (let k = 1; k <= (minutes * 60) / DT; k++) {
      // 車も見えていることにして、作り直しや先送りに頼れない条件にする
      const crossing = walkerCircles(walkers);
      traffic.update(DT, [...(bus ? bus.circles() : []), ...crossing], { x: 0, z: 0 }, walls, meadow.half * 2, () => true);
      const was = walkers.map(({ moving }) => moving);
      stepWalkers(walkers, DT, traffic.time, () => [...traffic.circles, ...(bus ? bus.circles() : [])]);
      walkers.forEach(({ moving }, i) => was[i] && !moving && crossed[i]++);
      since += DT;
      if (bus && bus.update(DT, road(), () => true) === "arrived") {
        arrived++;
        slowest = Math.max(slowest, since);
        since = 0;
      }
      last = traffic.cars.map((car, i) => {
        const [segment] = car.route;
        const was = last[i];
        travelled[i] += Math.hypot(car.x - was.x, car.z - was.z);
        halted[i] = car.speed < 0.05 ? halted[i] + DT : 0;
        longest = Math.max(longest, halted[i]);
        blocking[i] = inJunction(car) && car.speed < 0.05 ? blocking[i] + DT : 0;
        if (withWalkers) assert.ok(blocking[i] < 3, `交差点の中で止まり続けた ${car.x},${car.z}`);
        else assert.equal(blocking[i], 0, `交差点の中で止まった ${car.x},${car.z}`);
        const beyond = segment.approach ? car.travelled - (segment.length - segment.stop) : -1;
        if (segment === was.lane && was.beyond <= 0.02 && beyond > 0.02) assert.notEqual(traffic.lightFor(segment), "red");
        const from = segment.approach ? segment : was.from;
        if (segment.kind === "lane" && !segment.approach || from !== was.from) {
          if (was.from && segment.from === was.from.to) passed.add(`${was.from.from}>${was.from.to}>${segment.to}`);
        }
        return { x: car.x, z: car.z, lane: segment, beyond, from };
      });
      if (k % (600 / DT) === 0) {
        assert.ok(Math.min(...travelled) > 200, `10分の走行距離 ${travelled}`);
        travelled.fill(0);
      }
    }
    t.diagnostic(`最長の停止 ${longest.toFixed(1)}秒${bus ? `、到着${arrived}回、最長${slowest.toFixed(1)}秒` : ""}`);
    assert.ok(longest < 30, `${longest}秒止まった`);
    assert.equal(passed.size, 12, `${[...passed]}`);
    for (const count of crossed) assert.ok(count > minutes * 2, `渡った回数 ${crossed}`);
    if (bus) assert.ok(arrived > minutes * 2 && slowest < 60 && since < 60, `到着${arrived} 最長${slowest}`);
  });
}
