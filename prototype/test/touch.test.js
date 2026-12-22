import assert from "node:assert/strict";
import { test } from "node:test";
import { inputDirection } from "../src/movement.js";
import { LEVELS, Quality } from "../src/quality.js";
import { drivingInput, stickVector } from "../src/touch.js";
import { driveCar } from "../src/vehicle.js";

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

test("スティックを上に倒しても、アクセルを踏まなければ車は進まない", () => {
  const car = driveCar({ x: 0, z: 0, heading: 0, speed: 0, steer: 0 }, drivingInput({ stick: { x: 0, y: -1 } }), 1);
  assert.equal(car.speed, 0);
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
