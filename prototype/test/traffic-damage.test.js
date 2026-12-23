import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { shove, slide } from "../src/shove.ts";
import { Traffic } from "../src/traffic.ts";
import { carCircles, ownedCircles } from "../src/vehicle.ts";
import { speechOf, Villagers } from "../src/villagers.ts";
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


test("町の車は、秒速3m以下では傷まず、速いほど傷んで秒速8mで12.5、町の車が自分で触れた分では傷まない", () => {
  const damageAt = (speed) => {
    const [car] = new Traffic(meadow, 1).cars;
    hit(car, speed);
    return car.damage.amount;
  };
  assert.deepEqual([0, 3, 5, 8].map(damageAt), [0, 0, 5, 12.5]);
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
  assert.equal(car.damage.amount, 12.5);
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

/**
 * 後ろに1台いる車を壊す。where は線の上の割合か "turn"（曲がり道）、turn は当てる向き。
 * 後ろの車が壊れた車の先まで走り抜けたかと、壊れた車が止まった様子を返す。
 */
function wreckAhead(area, index, where, turn, others = () => []) {
  const traffic = new Traffic(area, 2);
  const [car, follower] = traffic.cars;
  const lane = traffic.lanes[index];
  traffic.putOn(car, lane);
  traffic.putOn(follower, lane);
  if (where === "turn") car.route.shift();
  car.travelled = car.route[0].length * (where === "turn" ? 0.5 : where);
  follower.travelled = Math.max(0, (where === "turn" ? lane.length : car.travelled) - 5);
  traffic.place(car);
  traffic.place(follower);
  wreck(car, turn);
  const obstacles = others(car);
  const player = { x: car.x, z: car.z };
  let driven = 0;
  let last = { x: follower.x, z: follower.z };
  let parked;
  let still = 0;
  for (let t = 0; t < 40 && !(driven > 20 && still > 2); t += STEP) {
    slide(traffic.cars, STEP, area.obstacles, world.bounds);
    traffic.update(STEP, obstacles, player, area.obstacles, world.bounds);
    const moved = Math.hypot(follower.x - last.x, follower.z - last.z);
    // 重なって置いた車が弾かれる動きは、走った距離に数えない
    if (moved < 0.5) driven += moved;
    last = { x: follower.x, z: follower.z };
    still = parked && car.x === parked.x && car.z === parked.z ? still + STEP : 0;
    parked = { x: car.x, z: car.z };
  }
  return { traffic, car, driven, still };
}

test("傷みきった町の車は、どのエリアの直線でも曲がり道でも、横や斜めから当てても脇で止まり、後ろの車が通り抜ける", () => {
  const turns = [0, Math.PI / 2, -Math.PI / 2, (3 * Math.PI) / 4];
  const places = [0.2, 0.6, "turn"];
  // 全部の組み合わせは時間がかかるので、位置と向きをずらしながら各エリアの線を回る
  const cases = world.areas.flatMap((area) => Array.from({ length: 8 }, (_, n) =>
    [area.id, (n * 3 + 1) % (area.roads.length * 2), places[n % 3], turns[n % 4]]));
  // 脇がすぐには見つかりにくかった置き方
  cases.push(["forest", 2, 0.2, turns[1]], ["festival", 1, 0.6, 0], ["field", 9, 0.2, turns[2]], ["meadow", 12, 0.6, turns[3]]);
  for (const [id, index, where, turn] of cases) {
    const area = world.areas.find((a) => a.id === id);
    const { car, driven, still, traffic } = wreckAhead(area, index, where, turn);
    const label = `${id} 線${index} ${where} ${turn.toFixed(1)}: 後ろ${driven.toFixed(0)}m`;
    assert.ok(car.damage.wrecked && car.speed === 0 && still > 2, label);
    assert.ok(driven > 20, label);
    assert.ok([...traffic.queues.values()].every((queue) => !queue.includes(car)), label);
  }
});

test("停めた車に囲まれて脇へまっすぐ行けない壊れた車も、しばらくすると道を空ける", () => {
  // 車の左右と前後を、すき間の狭い円で囲む
  const fence = (car) => Array.from({ length: 14 }, (_, i) => ({
    x: car.x + Math.sin((i * Math.PI) / 7) * 3, z: car.z + Math.cos((i * Math.PI) / 7) * 3, r: 0.5,
  }));
  const { car, traffic } = wreckAhead(meadow, 4, 0.6, 0, fence);
  assert.ok(traffic.clearsPaths(car), `(${car.x}, ${car.z})`);
});

test("傷みきった車は、今の場所か移り先が画面に映る間は、片付かない", () => {
  const traffic = new Traffic(meadow, 3);
  const [car] = traffic.cars;
  wreck(car);
  const drivenWith = (seen) => {
    for (let t = 0; t < 30; t += STEP) {
      slide(traffic.cars, STEP, meadow.obstacles, world.bounds);
      traffic.update(STEP, [], FAR, meadow.obstacles, world.bounds, seen);
    }
  };
  drivenWith((p) => Math.hypot(p.x - car.x, p.z - car.z) < 0.01);
  assert.ok(car.damage.wrecked, "今の場所が映る");
  drivenWith((p) => Math.hypot(p.x - car.x, p.z - car.z) > 0.01);
  assert.ok(car.damage.wrecked, "移り先が映る");
  drivenWith(() => false);
  assert.equal(car.damage.amount, 0);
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
  for (const seed of [1]) {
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
