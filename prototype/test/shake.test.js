import assert from "node:assert/strict";
import { test } from "node:test";
import { Shake, SHAKE_REACH, SHAKE_SECONDS } from "../src/shake.ts";
import { hitSounds } from "../src/impact-sounds.ts";
import { collideCar, driveCar } from "../src/vehicle.ts";

const DT = 1 / 60;
const crash = (impact) => [{ target: { kind: "rock" }, impact, broke: false }];

/** 揺れが続く間の、いちばん大きいずれ。 */
function peak(shake, blocked = false) {
  let most = 0;
  for (let t = 0; t < SHAKE_SECONDS * 2; t += DT) {
    const { x, y } = shake.update(DT, blocked);
    most = Math.max(most, Math.abs(x), Math.abs(y));
  }
  return most;
}

const shaken = (hits) => {
  const shake = new Shake();
  shake.hit(hits);
  return peak(shake);
};

test("強くぶつかるほど大きく揺れ、最高速より上の衝突でも大きくならない", () => {
  assert.ok(shaken(crash(5)) > 0);
  assert.ok(shaken(crash(8)) > shaken(crash(5)));
  assert.equal(shaken(crash(16)), shaken(crash(8)));
  assert.ok(shaken(crash(30)) <= SHAKE_REACH);
});

test("同じ衝突で鳴る音が大きいほど、揺れも大きい", () => {
  const hits = [crash(3.5), crash(5), crash(8), [{ target: { kind: "tree" }, impact: 5, broke: true }]];
  const felt = hits.map((h) => [hitSounds(h)[0].strength, shaken(h)]).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < felt.length; i++) assert.ok(felt[i][1] > felt[i - 1][1], JSON.stringify(felt));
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
