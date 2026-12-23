import assert from "node:assert/strict";
import { test } from "node:test";
import { CAR_RADIUS, MAX_REVERSE, MAX_SPEED, carCircles, collideCar, driveCar } from "../src/vehicle.ts";

const parked = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
const DT = 1 / 60;

function drive(car, input, seconds, obstacles = [], halfSize = 1000) {
  for (let t = 0; t < seconds; t += DT) {
    car = collideCar(driveCar(car, input, DT), obstacles, halfSize);
  }
  return car;
}

test("アクセルで車の向いている方向へ進む", () => {
  const car = drive(parked, { forward: true }, 1);
  assert.ok(car.z > 1);
  assert.equal(car.x, 0);
});

test("前進も後退も決まった最高速を超えない", () => {
  assert.equal(drive(parked, { forward: true }, 10).speed, MAX_SPEED);
  assert.equal(drive(parked, { back: true }, 10).speed, -MAX_REVERSE);
});

test("止まったままハンドルを切っても向きは変わらない", () => {
  assert.equal(drive(parked, { left: true }, 1).heading, 0);
});

test("前進中に左へ切ると左へ、右へ切ると右へ曲がる", () => {
  // +Zを向いた車の左手側は+X
  assert.ok(drive(parked, { forward: true, left: true }, 1).x > 0.1);
  assert.ok(drive(parked, { forward: true, right: true }, 1).x < -0.1);
});

test("ハンドブレーキで1秒以内に止まる", () => {
  assert.equal(drive({ ...parked, speed: MAX_SPEED }, { forward: true, brake: true }, 1).speed, 0);
});

test("何もしなければ自然に止まる", () => {
  assert.equal(drive({ ...parked, speed: 3 }, {}, 3).speed, 0);
});

test("壁に正面から当たると手前で止まる", () => {
  const wall = { minX: -5, maxX: 5, minZ: 10, maxZ: 12 };
  const car = drive(parked, { forward: true }, 5, [wall]);
  assert.ok(Math.abs(car.speed) < 0.2, `速度 ${car.speed}`);
  assert.ok(carCircles(car).every((c) => c.z + CAR_RADIUS <= 10.01));
});

test("壁に浅い角度で当たると壁に沿って進み続ける", () => {
  const wall = { minX: 1, maxX: 3, minZ: -5, maxZ: 60 };
  const car = drive({ ...parked, heading: 0.2, speed: 6 }, { forward: true }, 2, [wall]);
  assert.ok(car.z > 8, `z=${car.z}`);
  assert.ok(carCircles(car).every((c) => c.x + CAR_RADIUS <= 1.01));
});

test("町の外へは出ない", () => {
  const car = drive(parked, { forward: true }, 10, [], 20);
  assert.ok(carCircles(car).every((c) => c.z + CAR_RADIUS <= 20.01));
});
