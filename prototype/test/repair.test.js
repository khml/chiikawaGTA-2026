import assert from "node:assert/strict";
import { test } from "node:test";
import { CarDamage } from "../src/damage.ts";
import { repairTarget } from "../src/repair.js";

const car = (amount, x = 0, speed = 0) => {
  const damage = new CarDamage();
  damage.amount = amount;
  return { damage, state: { speed }, distanceTo: (p) => Math.abs(p.x - x) };
};
const here = { x: 0 };
const all = () => true;

test("運転中は、止まっている傷んだ車を直せる", () => {
  const driving = car(30);
  assert.equal(repairTarget([driving], driving, here, all), driving);
});

test("走っている間と、傷んでいない車は直せない", () => {
  for (const driving of [car(30, 0, 5), car(30, 0, -1), car(0)]) {
    assert.equal(repairTarget([driving], driving, here, all), null);
  }
});

test("歩きでは、そばの傷みきった車のうち、いちばん近い車を直せる", () => {
  const [far, close] = [car(100, 3), car(100, 1)];
  assert.equal(repairTarget([far, car(60), close], null, here, all), close);
});

test("歩きでは、途中まで傷んだ車と、離れた車は直せない", () => {
  assert.equal(repairTarget([car(75)], null, here, all), null);
  assert.equal(repairTarget([car(100)], null, here, () => false), null);
});
