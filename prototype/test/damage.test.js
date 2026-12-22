import assert from "node:assert/strict";
import * as THREE from "three";
import { test } from "node:test";
import { Car } from "../src/car.js";
import { CarDamage } from "../src/damage.js";
import { DamageLook } from "../src/props/car-damage.js";
import { createHeadlights } from "../src/props/night.js";
import { MAX_SPEED, TURBO_SPEED } from "../src/vehicle.js";

const OPEN = 1000;
const wall = { minX: -5, maxX: 5, minZ: 6, maxZ: 8 };
const hit = (impact, target = wall, broke = false) => ({ target, impact, broke });
const after = (...hits) => {
  const damage = new CarDamage();
  hits.forEach((h) => damage.apply([h]));
  return damage;
};
const wreckedDamage = () => after(...Array.from({ length: 8 }, () => hit(8)));

test("秒速3m未満の衝突では傷まず、速いほど多く傷み、最高速の正面衝突で12.5", () => {
  assert.equal(after(hit(2.9)).amount, 0);
  const amounts = [4, 5, 6.5, 8, 11].map((speed) => after(hit(speed)).amount);
  amounts.reduce((before, amount) => (assert.ok(amount > before, `${amounts}`), amount), 0);
  assert.equal(after(hit(8)).amount, 12.5);
});

test("対向車との正面衝突でも、傷みは壁への最高速の衝突まで（12.5、ターボで20）", () => {
  for (const [top, amount] of [[MAX_SPEED, 12.5], [TURBO_SPEED, 20]]) {
    const car = new Car("#f7a8b8", 0, 0, 0);
    car.topSpeed = top;
    car.state.speed = top;
    const other = { x: 0, z: 2.2, r: 0.85, kind: "trafficCar", owner: {} };
    car.update(1 / 60, { forward: true }, [other], OPEN, undefined, () => ({ impact: top + 3.4, keep: 1, circles: [] }));
    assert.equal(car.damage.amount, amount);
  }
});

test("木を倒すと2.5だけ傷み、茂みや小物を壊しても傷まない", () => {
  assert.equal(after(hit(8, { kind: "tree" }, true)).amount, 2.5);
  for (const kind of ["bush", "hibiscus", "toadstool"]) assert.equal(after(hit(8, { kind }, true)).amount, 0, kind);
});

test("同じコマの複数の相手は、1回の衝突として数える", () => {
  const damage = new CarDamage();
  damage.apply([hit(8), hit(8)]);
  assert.equal(damage.amount, 12.5);
});

test("壁にまっすぐ走り込んだ車は傷む", () => {
  const car = new Car("#f7a8b8", 0, 0, 0);
  for (let i = 0; i < 180; i++) car.update(1 / 60, { forward: true }, [wall], OPEN);
  assert.ok(car.damage.amount > 5 && car.damage.amount <= 12.5, `${car.damage.amount}`);
});

test("傷みは25ごとに段階が上がり、75以上は最高速が7割になり、100で止まる", () => {
  const damage = new CarDamage();
  for (const [amount, stage, factor] of [[24, 0, 1], [25, 1, 1], [50, 2, 1], [75, 3, 0.7], [100, 4, 0.7]]) {
    damage.amount = amount;
    assert.equal(damage.stage, stage, `${amount}`);
    assert.equal(damage.speedFactor, factor, `${amount}`);
  }
  assert.equal(damage.wrecked, true);
});

test("煙の出る車は、ターボエンジンがあっても最高速の7割までしか出ない", () => {
  for (const top of [MAX_SPEED, TURBO_SPEED]) {
    const car = new Car("#f7a8b8", 0, 0, 0);
    car.topSpeed = top;
    car.damage.amount = 80;
    for (let i = 0; i < 600; i++) car.update(1 / 60, { forward: true }, [], OPEN);
    assert.ok(Math.abs(car.state.speed - top * 0.7) < 0.01, `${car.state.speed}`);
    assert.equal(car.topSpeed, top);
  }
});

test("傷みきった車は、アクセルを踏んでもゆっくり止まる", () => {
  const car = new Car("#f7a8b8", 0, 0, 0);
  car.state.speed = 8;
  car.damage.amount = 100;
  car.update(1 / 60, { forward: true }, [], OPEN);
  assert.ok(car.state.speed > 7, "急には止まらない");
  for (let i = 0; i < 600; i++) car.update(1 / 60, { forward: true }, [], OPEN);
  assert.equal(car.state.speed, 0);
});

test("傷みきった車は30秒で直り、途中まで傷んだ車は自然には直らない", () => {
  const wrecked = wreckedDamage();
  wrecked.update(29.9);
  assert.equal(wrecked.wrecked, true);
  wrecked.update(0.2);
  assert.equal(wrecked.amount, 0);
  const partly = after(hit(8));
  partly.update(1000);
  assert.equal(partly.amount, 12.5);
  partly.repair();
  assert.equal(partly.amount, 0);
});

test("見た目は段階ごとに変わり、直ると元に戻る", () => {
  const car = new Car("#f7a8b8", 0, 0, 0);
  car.object.add(createHeadlights());
  const look = new DamageLook(car.model);
  const emitted = [];
  const debris = { emit: (at, options) => emitted.push(options) };
  const snapshot = () => ({
    dents: look.dents.filter((d) => d.visible).length > 0,
    frontBumper: car.model.bumpers[0].visible,
    tilted: car.model.bumpers[0].rotation.z !== 0,
    headlight: car.object.getObjectByName("headlight").visible,
    lamp: car.model.lamp.material === look.lit,
  });
  const see = (amount) => {
    car.damage.amount = amount;
    emitted.length = 0;
    look.update(1, car.damage, car, debris);
    return { ...snapshot(), smoke: emitted[0]?.colors[0] };
  };
  const fine = see(0);
  assert.deepEqual(see(25), { ...fine, dents: true, tilted: true });
  assert.deepEqual(see(50), {
    ...fine, dents: true, tilted: true, frontBumper: false, headlight: false, lamp: false, smoke: undefined,
  });
  const white = see(75).smoke;
  const dark = see(100).smoke;
  assert.ok(new THREE.Color(white).getHSL({}).l > 0.8 && new THREE.Color(dark).getHSL({}).l < 0.4, `${white} ${dark}`);
  assert.deepEqual(see(0), fine);
});

test("へこみは車体の色を暗くした色で、同じ色の車どうしは形と材質を使い回す", () => {
  const [a, b] = [new Car("#f7a8b8", 0, 0, 0), new Car("#f7a8b8", 0, 0, 0)].map((car) => new DamageLook(car.model));
  a.show(1);
  b.show(1);
  assert.equal(a.dents[0].material, b.dents[0].material);
  assert.equal(a.dents[0].geometry, b.dents[0].geometry);
  const dent = a.dents[0].material.color.getHSL({});
  const body = a.model.body.color.getHSL({});
  assert.ok(Math.abs(dent.h - body.h) < 0.02 && dent.l < body.l, `${dent.h} ${body.h}`);
});

test("煙は、見ている人の近くの車だけが出す", () => {
  const car = new Car("#f7a8b8", 0, 0, 0);
  car.damage.amount = 100;
  const look = new DamageLook(car.model);
  let puffs = 0;
  const debris = { emit: () => puffs++ };
  look.update(1, car.damage, car, debris, { x: 0, z: 200 });
  assert.equal(puffs, 0);
  look.update(1, car.damage, car, debris, { x: 0, z: 10 });
  assert.equal(puffs, 1);
});

test("動く車にぶつかったときは、相対の速さで傷む", () => {
  const other = { x: 0, z: 2.2, r: 0.85, kind: "trafficCar", owner: {} };
  for (const [impact, amount] of [[0.5, 0], [8, 12.5]]) {
    const car = new Car("#f7a8b8", 0, 0, 0);
    car.state.speed = 8;
    car.update(1 / 60, { forward: true }, [other], OPEN, undefined, () => ({ impact, keep: 1, circles: [] }));
    assert.ok(Math.abs(car.damage.amount - amount) < 0.01, `${impact}: ${car.damage.amount}`);
  }
});

test("傷んだまま車体の色が変わると、へこみも新しい色を暗くした色になる", () => {
  const car = new Car("#f7a8b8", 0, 0, 0);
  const look = new DamageLook(car.model);
  car.damage.amount = 25;
  look.update(1, car.damage, car, { emit() {} });
  const before = look.dents[0].material.color.getHex();
  car.setColor("#3a6fd8");
  look.update(1, car.damage, car, { emit() {} });
  assert.notEqual(look.dents[0].material.color.getHex(), before);
});

test("普通の車は、最高速の正面衝突を8回するまで動かなくならない", () => {
  const damage = new CarDamage();
  for (let i = 0; i < 7; i++) damage.apply([{ target: { kind: "rock" }, impact: 8, broke: false }]);
  assert.equal(damage.wrecked, false);
  damage.apply([{ target: { kind: "rock" }, impact: 8, broke: false }]);
  assert.equal(damage.wrecked, true);
});
