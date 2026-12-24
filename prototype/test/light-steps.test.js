import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOARD_DISTANCE, Crew } from "../src/town/crew.js";
import { VillagerView } from "../src/villager-view.js";
import { carCircles } from "../src/vehicle.ts";

const carAt = (x, z, { heading = 0, wrecked = false } = {}) => ({
  state: { x, z, heading }, damage: { wrecked },
  distanceTo: (p) => Math.min(...carCircles({ x, z, heading }).map((c) => Math.hypot(c.x - p.x, c.z - p.z) - c.r)),
});
const nearest = (cars) => Crew.prototype.nearestCar.call({ cars, leader: { position: { x: 0, z: 0 } } });

describe("乗れる車", () => {
  it("手の届くうちで、いちばん近い車を選ぶ", () => {
    const [far, close] = [carAt(2, 0), carAt(1.8, 0)];
    assert.equal(nearest([carAt(40, 0), far, close]), close);
  });

  it("どの向きに停めた車も、手の届くぎりぎりの所から乗れる", () => {
    for (let heading = 0; heading < Math.PI; heading += 0.1) {
      let car = carAt(0, 0, { heading });
      for (let x = 0; car.distanceTo({ x: 0, z: 0 }) < BOARD_DISTANCE; x += 0.02) {
        assert.equal(nearest([car]), car);
        car = carAt(x, 0, { heading });
      }
    }
  });

  it("壊れた車と、離れた車には乗れない", () => {
    assert.equal(nearest([carAt(1.8, 0, { wrecked: true }), carAt(5, 0)]), null);
  });
});

/** 1秒間進めて、手足を動かした回数と、動かした秒数の合計を返す。 */
function animateAt(distance) {
  const moved = [];
  const view = Object.assign(Object.create(VillagerView.prototype), {
    state: { x: distance, z: 0, heading: 0, moving: true, height: 0, greeting: 0 },
    object: { position: { set() {} }, rotation: {} },
    character: { animate: (dt) => moved.push(dt) },
    bubble: { say() {} },
    lines: [], index: 0,
  });
  for (let i = 0; i < 60; i++) view.update(1 / 60, false, { x: 0, z: 0 });
  return { times: moved.length, seconds: moved.reduce((a, b) => a + b, 0) };
}

describe("住人の手足の動き", () => {
  it("近くでは毎回、遠くでは回数を減らして動かす", () => {
    assert.equal(animateAt(5).times, 60);
    assert.ok(animateAt(40).times <= 20);
  });

  it("遠くでも、動く速さは変わらない", () => {
    assert.ok(Math.abs(animateAt(40).seconds - 1) < 0.06);
  });
});
