import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { shove, slide } from "../src/shove.js";
import { Traffic } from "../src/traffic.js";
import { carCircles, ownedCircles } from "../src/vehicle.js";
import { speechOf, Villagers } from "../src/villagers.js";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const meadow = world.areas.find((area) => area.id === "meadow");
const STEP = 1 / 30;
const FAR = { x: 1000, z: 1000 };

/** 車の後ろから、秒速 speed でぶつける。turn は車の向きから見た、ぶつける向き。 */
function hit(car, speed, turn = 0) {
  const angle = car.heading + turn;
  const [circle] = ownedCircles(carCircles(car), "trafficCar", car);
  shove({ target: circle, direction: { x: Math.sin(angle), z: Math.cos(angle) }, speed, depth: 0.05, point: circle },
    { x: 0, z: 0, heading: angle, steer: 0, speed }, { walls: [], bounds: 1000, others: [], chase: false });
  if (car.push) car.push.apart = 1;
}

const wreck = (car, turn = 0) => {
  car.damage.amount = 95;
  hit(car, 8, turn);
  assert.ok(car.damage.wrecked);
};

function drive(traffic, seconds, player, each) {
  for (let t = 0; t < seconds; t += STEP) {
    slide(traffic.cars, STEP, meadow.obstacles, world.bounds);
    traffic.update(STEP, [], player, meadow.obstacles, world.bounds);
    each?.(t);
  }
}

/** 道の上にいて、どの線の通行も塞いでいないか。 */
const aside = (traffic, car) => traffic.clearsPaths(car);

test("町の車は、ぶつけた速さに応じて傷み、町の車が自分で触れた分では傷まない", () => {
  const damageAt = (speed) => {
    const [car] = new Traffic(meadow, 1).cars;
    hit(car, speed);
    return car.damage.amount;
  };
  assert.deepEqual([0, 3, 5, 8].map(damageAt), [0, 0, 10, 25]);
  // 止まっているプレイヤーの車へ、町の車の方から近づく
  const [car] = new Traffic(meadow, 1).cars;
  car.speed = 3.4;
  hit(car, 0, Math.PI);
  assert.equal(car.damage.amount, 0);
});

test("触れ続けている間の衝突は、1回として数える", () => {
  const [car] = new Traffic(meadow, 1).cars;
  hit(car, 8);
  car.push.apart = 0;
  hit(car, 8);
  assert.equal(car.damage.amount, 25);
});

test("押された車が次の車へぶつかると、次の車も傷む", () => {
  const traffic = new Traffic(meadow, 2);
  const [a, b] = traffic.cars;
  Object.assign(b, { x: a.x + Math.sin(a.heading) * 2.4, z: a.z + Math.cos(a.heading) * 2.4, heading: a.heading, speed: 0 });
  hit(a, 11);
  const before = b.damage.amount;
  slide(traffic.cars, STEP, [], world.bounds);
  for (let i = 0; i < 30; i++) slide(traffic.cars, STEP, [], world.bounds);
  assert.ok(before === 0 && b.damage.amount > 0, `${b.damage.amount}`);
});

test("傷みきった町の車は、道の脇へ寄って、そのまま止まる", () => {
  for (let index = 0; index < meadow.roads.length * 2; index += 3) {
    const traffic = new Traffic(meadow, 1);
    const [car] = traffic.cars;
    traffic.putOn(car, traffic.lanes[index]);
    wreck(car);
    drive(traffic, 15, car);
    assert.ok(aside(traffic, car) && car.speed === 0, `線${index} (${car.x}, ${car.z})`);
    const parked = { x: car.x, z: car.z };
    drive(traffic, 10, car);
    assert.deepEqual({ x: car.x, z: car.z }, parked);
    assert.ok([...traffic.queues.values()].every((queue) => !queue.includes(car)));
  }
});

test("壊れた車があっても、ほかの車は10分間、動けないままにならない", () => {
  for (const area of world.areas) {
    for (const seed of [1, 2, 3]) {
      const traffic = new Traffic(area, area.traffic, seed);
      const stopped = traffic.cars.map(() => 0);
      const [victim] = traffic.cars;
      let worst = 0;
      let t = 0;
      // プレイヤーが壊れた車のそばに居続けると、片付けは起きない
      for (; t < 600; t += STEP) {
        if (Math.abs(t - seed * 7) < STEP / 2) wreck(victim, seed);
        slide(traffic.cars, STEP, area.obstacles, world.bounds);
        traffic.update(STEP, [], victim, area.obstacles, world.bounds);
        traffic.cars.forEach((car, i) => {
          stopped[i] = car !== victim && car.speed < 0.05 ? stopped[i] + STEP : 0;
          worst = Math.max(worst, stopped[i]);
        });
      }
      assert.ok(worst < 30, `${area.id} 種${seed}: ${worst.toFixed(1)}秒`);
    }
  }
});

test("分かれ目で何台も続けて壊しても、走れる車は10分の間に動けなくならない", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    for (const area of world.areas) {
      const traffic = new Traffic(area, area.traffic, seed);
      const idle = traffic.cars.map(() => 0);
      let next = 3;
      let wrecks = 0;
      for (let t = 0; t < 600; t += STEP) {
        const turning = traffic.cars.find((car) => !car.push && car.route[0].kind === "turn");
        if (t > next && turning) {
          wreck(turning, wrecks % 2 ? 1 : -1);
          wrecks++;
          next = t + 25;
        }
        slide(traffic.cars, STEP, area.obstacles, world.bounds);
        traffic.update(STEP, [], area.center, area.obstacles, world.bounds);
        traffic.cars.forEach((car, i) => {
          idle[i] = car.speed > 0.2 || car.push || car.damage.wrecked ? 0 : idle[i] + STEP;
          assert.ok(idle[i] < 40, `${area.id} 種${seed} ${t.toFixed(0)}秒`);
        });
      }
      assert.ok(wrecks >= area.traffic, `${area.id} ${wrecks}`);
    }
  }
});

test("傷みきって20秒以上たった車は、離れると、傷みのない車として別の道から走り出す", () => {
  const traffic = new Traffic(meadow, 3);
  const [car] = traffic.cars;
  const road = (c) => [c.route[0].from, c.route[0].to].sort().join();
  wreck(car);
  const before = road(car);
  drive(traffic, 19, FAR);
  assert.ok(car.damage.wrecked);
  drive(traffic, 15, car);
  assert.ok(car.damage.wrecked, "そばにいる間は片付かない");
  drive(traffic, 2, FAR);
  assert.equal(car.damage.amount, 0);
  assert.ok(!car.push && road(car) !== before);
  assert.equal(traffic.cars.length, 3);
  const from = { x: car.x, z: car.z };
  drive(traffic, 5, FAR);
  assert.ok(Math.hypot(car.x - from.x, car.z - from.z) > 1);
});

test("強くぶつけると、近くの住人だけが驚いた一言を話す", () => {
  const [car] = new Traffic(meadow, 1).cars;
  hit(car, 4);
  assert.ok(!car.jolted);
  const [other] = new Traffic(meadow, 1).cars;
  hit(other, 8);
  assert.ok(other.jolted);
  const villagers = new Villagers(meadow.circuits, 6);
  const [near] = villagers.list;
  villagers.startle(near);
  assert.equal(speechOf(near, 0, ["こんにちは"]), "びっくりした！");
  const far = villagers.list.filter((v) => Math.hypot(v.x - near.x, v.z - near.z) > 7);
  assert.ok(far.length && far.every((v) => !v.startled));
  for (let i = 0; i < 100; i++) villagers.update(STEP, [], [], null);
  assert.equal(speechOf({ ...near, talking: false, greeting: 0 }, 0, ["こんにちは"]), null);
});
