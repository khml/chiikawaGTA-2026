import assert from "node:assert/strict";
import { test } from "node:test";
import { inputDirection } from "../src/movement.ts";
import { LevelMemory, LEVELS, Quality } from "../src/quality.ts";
import { drivingInput, stickVector } from "../src/touch.js";
import { driveCar } from "../src/vehicle.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);

test("スティックに触れただけでは動かない", () => {
  assert.deepEqual(stickVector(5, -5, 50), { x: 0, y: 0 });
});

test("スティックは、指が輪の外へ出ても傾きが1を超えず、向きは指のまま", () => {
  const v = stickVector(300, -400, 50);
  near(v.x, 0.6);
  near(v.y, -0.8);
});

test("スティックを倒した向きへ、キーと同じように歩く", () => {
  for (const yaw of [0, 1, -2.5]) {
    const up = inputDirection({ stick: { x: 0, y: -0.5 } }, yaw);
    const key = inputDirection({ forward: true }, yaw);
    near(up.x, key.x);
    near(up.z, key.z);
    const right = inputDirection({ stick: { x: 1, y: 0 } }, yaw);
    near(right.x, inputDirection({ right: true }, yaw).x);
  }
});

test("運転中は、スティックを倒した側へ、倒した量に応じて曲がる", () => {
  const turn = (x) => {
    let car = { x: 0, z: 0, heading: 0, speed: 5, steer: 0 };
    for (let i = 0; i < 60; i++) car = driveCar(car, drivingInput({ gas: true, stick: { x, y: -0.4 } }), 1 / 60);
    return car.heading;
  };
  assert.ok(turn(-1) > turn(-0.4) && turn(-0.4) > 0);
  assert.ok(turn(1) < 0);
  near(turn(0), 0);
});

const parked = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
/** held のまま seconds 秒走らせた車。 */
function hold(car, held, seconds) {
  for (let i = 0; i < seconds * 60; i++) car = driveCar(car, drivingInput(held), 1 / 60);
  return car;
}
const [up, down, left, right] = [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }];

test("アクセルを押さなくても、スティックを上へ倒すと車が進み、離すとアクセルを離したときと同じように止まる", () => {
  const moving = hold(parked, { stick: up }, 2);
  assert.equal(moving.speed, hold(parked, { gas: true }, 2).speed);
  assert.ok(moving.z > 5);
  assert.deepEqual(hold(moving, { stick: null }, 1), hold(moving, { gas: false }, 1));
  assert.equal(hold(moving, { stick: null }, 6).speed, 0);
});

test("スティックを真横や斜め上へ倒すと、進みながらその側へ曲がる", () => {
  for (const y of [0, -0.7]) {
    const [l, r] = [left, right].map((stick) => hold(parked, { stick: { ...stick, y } }, 1));
    assert.ok(l.speed > 3 && l.heading > 0.1);
    assert.ok(r.speed > 3 && r.heading < -0.1);
  }
});

test("真横へ倒した指が少し下へずれても、進み続ける", () => {
  assert.ok(hold(parked, { stick: { x: 0.95, y: 0.3 } }, 1).speed > 3);
});

test("スティックを下へ倒すと、離したときより早く減速し、止まったあとに後退する", () => {
  const moving = { ...parked, speed: 6 };
  const slowed = hold(moving, { stick: down }, 0.4);
  assert.ok(slowed.speed > 0 && slowed.speed < hold(moving, {}, 0.4).speed - 2);
  assert.ok(hold(moving, { stick: down }, 2).speed < -1);
});

test("スティックを前へ倒したままでも、ブレーキを押すと減速し、押し続けると後退する", () => {
  const moving = { ...parked, speed: 6 };
  const braking = { stick: up, pedal: true };
  assert.equal(hold(moving, braking, 0.4).speed, hold(moving, { pedal: true }, 0.4).speed);
  assert.ok(hold(moving, braking, 2).speed < 0);
});

test("アクセルを押している間は、スティックが下へずれても減速しない", () => {
  assert.equal(hold(parked, { gas: true, stick: { x: 0.5, y: 0.8 } }, 1).speed, hold(parked, { gas: true }, 1).speed);
});

test("スティックに触れただけでは、車は動かない", () => {
  assert.equal(hold(parked, { stick: stickVector(5, -5) }, 1).speed, 0);
});

test("描画が遅いと画質が1段ずつ下がり、いちばん下で止まる", () => {
  const applied = [];
  const quality = new Quality((level) => applied.push(level));
  for (let i = 0; i < 400; i++) quality.frame(1 / 20);
  assert.deepEqual(applied, LEVELS);
});

test("十分に速いときや、画面を離れて戻ったときは、画質が下がらない", () => {
  const applied = [];
  const quality = new Quality((level) => applied.push(level));
  for (let i = 0; i < 2000; i++) quality.frame(i % 50 ? 1 / 60 : 5);
  assert.equal(applied.length, 1);
});

test("画質を固定すると、描画が遅くても下がらない", () => {
  const applied = [];
  const quality = new Quality((level) => applied.push(level));
  quality.pin(1);
  for (let i = 0; i < 200; i++) quality.frame(0.1);
  assert.deepEqual(applied, [LEVELS[0], LEVELS[1]]);
});

const BEST = { level: 0, coarse: false };

/** 前に遊んだときの画質を覚えておく所と、その日付。 */
function kept(record) {
  const saved = { record, day: 0 };
  const memory = new LevelMemory({ read: () => saved.record, write: (value) => (saved.record = value) }, () => saved.day * 24 * 60 * 60 * 1000);
  return { saved, memory };
}

test("前に下がった画質から始めるが、3日たつと忘れて、いちばん良い画質から始める", () => {
  const { saved, memory } = kept(null);
  const quality = new Quality(() => {}, memory.read(), (settled) => memory.write(settled));
  for (let i = 0; i < 100; i++) quality.frame(1 / 20);
  assert.equal(quality.level, 2);
  const applied = [];
  saved.day = 2;
  new Quality((level) => applied.push(level), memory.read());
  assert.deepEqual(applied, [LEVELS[2]]);
  saved.day = 3;
  assert.deepEqual(memory.read(), BEST);
});

test("粗い刻みで落ち着いた機器は、次も粗い刻みから始める", () => {
  const { memory } = kept(null);
  memory.write({ level: 1, coarse: true });
  assert.deepEqual(memory.read(), { level: 1, coarse: true });
});

test("理由を見ずに画質を下げていたころの記録は、引き継がない", () => {
  assert.deepEqual(kept({ level: 3, at: 0 }).memory.read(), BEST);
});

test("画質の記録が無い、壊れている、先の日付のときは、いちばん良い画質から始める", () => {
  for (const record of [null, {}, { level: 9, rule: 2, at: 0 }, { level: "2", rule: 2 }, { level: 2, rule: 2, at: 1e15 }]) assert.deepEqual(kept(record).memory.read(), BEST);
});

test("確かめるために固定した画質は、次に始めるときに残らない", () => {
  const { saved, memory } = kept(null);
  new Quality(() => {}, undefined, (settled) => memory.write(settled)).pin(3);
  assert.equal(saved.record, null);
});
