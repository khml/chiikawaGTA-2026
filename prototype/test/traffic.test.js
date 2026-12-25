import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld } from "../src/world.ts";
import { meadow as area } from "../src/areas/meadow/index.js";
import * as AREAS from "../src/areas/index.js";
import { distanceToLine, headingOn, pointOn, ROAD_WIDTH, roadHalfOf } from "../src/layout.ts";
import { Traffic } from "../src/traffic.ts";
import { carCircles } from "../src/vehicle.ts";

const { areas: [meadow] } = createWorld([area]);
const DT = 1 / 30;
const nowhere = { x: 999, z: 999 };

function run(traffic, seconds, obstacles, eachStep = () => {}, player = nowhere) {
  for (let t = 0; t < seconds; t += DT) {
    traffic.update(DT, obstacles, player);
    eachStep();
  }
}

const touching = (a, b, slack = 0.02) => carCircles(a).some((p) =>
  carCircles(b).some((q) => Math.hypot(p.x - q.x, p.z - q.z) < p.r + q.r - slack));

test("道と通路の幅は5.0m", () => {
  assert.equal(ROAD_WIDTH, 5);
});

test("向かい合う町の車の間は、どのエリアのどの道でも0.7m以上ある", () => {
  for (const place of createWorld(Object.values(AREAS)).areas) {
    const { lanes } = new Traffic(place, 1);
    for (const lane of lanes) {
      const oncoming = lanes.find((l) => l.from === lane.to && l.to === lane.from);
      // 端の点は、相手の車線が先に終わっていて、横に並ばない
      for (const p of lane.points.slice(2, -2)) {
        const [body] = carCircles({ ...p, heading: 0 });
        const between = distanceToLine(p, oncoming.points) - body.r * 2;
        assert.ok(between >= 0.7, `${place.name} ${lane.from}-${lane.to} ${between.toFixed(2)}m`);
      }
    }
  }
});

for (const seed of [1, 7, 42]) {
  test(`10分走っても、ぶつからず、詰まらず、道路から出ない（種${seed}）`, () => {
    const traffic = new Traffic(meadow, 6, seed);
    const travelled = traffic.cars.map(() => 0);
    let last = traffic.cars.map(({ x, z }) => ({ x, z }));
    let longestStop = 0;
    run(traffic, 600, [], () => {
      traffic.cars.forEach((car, i) => {
        const moved = Math.hypot(car.x - last[i].x, car.z - last[i].z);
        assert.ok(moved < 0.3, `車${i}が${moved}m飛んだ`);
        travelled[i] += moved;
        longestStop = Math.max(longestStop, car.stuck);
        assert.ok(meadow.distanceToRoad(car) < ROAD_WIDTH / 2, `道路の外 ${car.x},${car.z}`);
        for (const other of traffic.cars.slice(i + 1)) assert.ok(!touching(car, other), "衝突");
      });
      last = traffic.cars.map(({ x, z }) => ({ x, z }));
    });
    assert.ok(Math.min(...travelled) > 1000, `走行距離 ${travelled}`);
    assert.ok(longestStop < 12, `最長停車 ${longestStop}秒`);
  });
}

const headOf = (car) => car.route[0];
const beyondLine = (car) => car.travelled - (headOf(car).length - headOf(car).stop);
/** lane の始めに車を置き、次に行く先を選ぶ。 */
function enterFrom(traffic, car, from, to, next, travelled = 0) {
  const lane = traffic.lanes.find((l) => l.from === from && l.to === to);
  const after = traffic.lanes.find((l) => l.from === to && l.to === next);
  traffic.release(car);
  Object.assign(car, { route: [lane, traffic.turns.get(lane).get(after), after], travelled, speed: 0, stuck: 0 });
  traffic.extend(car);
  traffic.place(car);
}

test("信号のある分かれ目は、大通りの2か所だけ", () => {
  assert.deepEqual([...new Set(new Traffic(meadow, 1).lanes.filter((l) => l.approach).map((l) => l.to))].sort(), ["lane-north", "north"]);
  for (const place of createWorld(Object.values(AREAS)).areas.slice(1)) {
    assert.ok(new Traffic(place, 1).lanes.every((l) => !l.approach), place.name);
  }
});

test("赤で待つ車の車体は、交わる道にはみ出さない", () => {
  for (const lane of new Traffic(meadow, 1).lanes.filter((l) => l.approach)) {
    const at = lane.length - lane.stop;
    const body = carCircles({ ...pointOn(lane, at), heading: headingOn(lane, at) });
    const crossing = meadow.roads.filter((road) => [road.from, road.to].includes(lane.to) && ![road.from, road.to].includes(lane.from)
      && !!road.half !== (lane.approach === "main"));
    assert.ok(crossing.length);
    for (const road of crossing) {
      const gap = Math.min(...body.map((c) => distanceToLine(c, road.points) - c.r)) - roadHalfOf(road);
      assert.ok(gap > 0.5, `${lane.from}-${lane.to} ${gap}`);
    }
  }
});

for (const [from, to, next, red] of [["northwest", "north", "lane-north", "side"], ["B", "north", "northwest", "main"], ["lane-east", "lane-north", "northeast", "main"]]) {
  test(`${from}から来た車は、赤の間は停止線で待ち、青になると渡る`, () => {
    const traffic = new Traffic(meadow, 1);
    const [car] = traffic.cars;
    const redAt = red === "side" ? 11 : 0;
    const lane = traffic.lanes.find((l) => l.from === from && l.to === to);
    enterFrom(traffic, car, from, to, next, lane.length - lane.stop - 6);
    traffic.time = redAt;
    run(traffic, 9, [], () => assert.ok(beyondLine(car) <= 0.02));
    assert.equal(car.speed, 0);
    assert.equal(car.stuck, 0);
    run(traffic, 12, []);
    assert.notEqual(headOf(car), lane);
  });
}

test("赤で待つ列の車は、赤が長くても詰まった車として数えない", () => {
  const traffic = new Traffic(meadow, 3);
  const lane = traffic.lanes.find((l) => l.from === "B" && l.to === "north");
  traffic.cars.forEach((car, i) => enterFrom(traffic, car, "B", "north", "northwest", lane.length - lane.stop - i * 4));
  // 脇道が赤に変わったところから、次の青の直前まで
  traffic.time = 20;
  run(traffic, 11.9, []);
  for (const car of traffic.cars) {
    assert.equal(headOf(car), lane);
    assert.ok(car.stuck < 1, `${car.stuck}`);
  }
});

test("先に並んだ車の出る先がふさがっていても、別の向きの車は青で進む", () => {
  const traffic = new Traffic(meadow, 2);
  const [blocked, free] = traffic.cars;
  enterFrom(traffic, blocked, "northwest", "north", "B", 26.5);
  const exit = traffic.lanes.find((l) => l.from === "north" && l.to === "B");
  const parked = carCircles({ ...pointOn(exit, 2), heading: 0 });
  run(traffic, 1, parked);
  enterFrom(traffic, free, "lane-north", "north", "northwest", 4);
  run(traffic, 6, parked);
  assert.equal(headOf(blocked).to, "north");
  assert.ok(beyondLine(blocked) <= 0.02);
  assert.notEqual(headOf(free).to, "north");
});

test("前に人が立つと手前で止まり、いなくなると走り出す", () => {
  const traffic = new Traffic(meadow, 1);
  const [car] = traffic.cars;
  const person = { x: car.x + Math.sin(car.heading) * 5, z: car.z + Math.cos(car.heading) * 5, r: 0.4 };
  run(traffic, 5, [person]);
  assert.equal(car.speed, 0);
  assert.ok(carCircles(car).every((c) => Math.hypot(c.x - person.x, c.z - person.z) > c.r + person.r));
  run(traffic, 2, []);
  assert.ok(car.speed > 2);
});

test("道をふさがれ続けた車は、プレイヤーから離れていれば別の道へ移る", () => {
  const traffic = new Traffic(meadow, 1);
  const [car] = traffic.cars;
  const wreck = { x: car.x + Math.sin(car.heading) * 4, z: car.z + Math.cos(car.heading) * 4, r: 0.85 };
  run(traffic, 18, [wreck]);
  assert.ok(Math.hypot(car.x - wreck.x, car.z - wreck.z) > 4.5);
});

test("プレイヤーの近くでふさがれた車は、消えずに待つ", () => {
  const traffic = new Traffic(meadow, 1);
  const [car] = traffic.cars;
  const wreck = { x: car.x + Math.sin(car.heading) * 4, z: car.z + Math.cos(car.heading) * 4, r: 0.85 };
  run(traffic, 20, [wreck], undefined, wreck);
  assert.ok(Math.hypot(car.x - wreck.x, car.z - wreck.z) < 4.5);
});
