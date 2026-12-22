import assert from "node:assert/strict";
import { test } from "node:test";
import { Shake, SHAKE_REACH, SHAKE_SECONDS } from "../src/shake.js";
import { collideCar, driveCar, MAX_SPEED } from "../src/vehicle.js";

const DT = 1 / 60;
const crash = (impact) => [{ target: {}, impact, broke: false }];

/** 揺れが続く間の、いちばん大きいずれ。 */
function peak(shake, blocked = false) {
  let most = 0;
  for (let t = 0; t < SHAKE_SECONDS * 2; t += DT) {
    const { x, y } = shake.update(DT, blocked);
    most = Math.max(most, Math.abs(x), Math.abs(y));
  }
  return most;
}

const shaken = (hits, limit) => {
  const shake = new Shake();
  shake.hit(hits, limit);
  return peak(shake);
};

test("強くぶつかるほど大きく揺れ、最高速より上の衝突でも大きくならない", () => {
  assert.ok(shaken(crash(5)) > 0);
  assert.ok(shaken(crash(8)) > shaken(crash(5)));
  assert.ok(shaken(crash(16), MAX_SPEED) === shaken(crash(8)));
  assert.ok(shaken(crash(30)) <= SHAKE_REACH);
});

test("傷まない遅い衝突と、草や小物を壊しただけでは揺れない", () => {
  assert.equal(shaken(crash(2)), 0);
  assert.equal(shaken([{ target: { kind: "bush" }, impact: 8, broke: true }]), 0);
  assert.equal(shaken([]), 0);
});

test("揺れは短い時間で止まる", () => {
  const shake = new Shake();
  shake.hit(crash(8));
  for (let t = 0; t <= SHAKE_SECONDS; t += DT) shake.update(DT);
  assert.deepEqual(shake.update(DT), { x: 0, y: 0 });
});

test("壁に押し付けたまま走り続けても、揺れ続けない", () => {
  const shake = new Shake();
  const wall = { minX: -10, maxX: 10, minZ: 6, maxZ: 8 };
  let car = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
  let last = 0;
  for (let t = 0; t < 6; t += DT) {
    car = collideCar(driveCar(car, { forward: true }, DT), [wall], 100);
    shake.hit(car.hits);
    const { x, y } = shake.update(DT);
    if (x || y) last = t;
  }
  assert.ok(last > 0 && last < 3, `${last}`);
});

test("揺れを減らす設定の機器では揺れない", () => {
  const shake = new Shake(() => true);
  shake.hit(crash(8));
  assert.equal(peak(shake), 0);
});

test("お店や一覧を開いている間は揺れず、閉じたあとにも持ち越さない", () => {
  const shake = new Shake();
  shake.hit(crash(8));
  assert.equal(peak(shake, true), 0);
  assert.equal(peak(shake), 0);
});
