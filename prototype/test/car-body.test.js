import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { CarBody } from "../src/car-body.ts";
import { loadPhysics, Physics } from "../src/physics.ts";
import { TICK_SECONDS } from "../src/ticks.ts";

const BOUNDS = [{ minX: -50, maxX: 50, minZ: -50, maxZ: 50 }];
before(loadPhysics);

/** +Z へ speed で走らせ、毎刻みの姿を返す。横転したら、進み方も物理に任せる。 */
function drive({ speed = 8, seconds = 3, x = 0, ramp, each = () => {} } = {}) {
  const physics = new Physics(BOUNDS);
  if (ramp) physics.addRamp(ramp);
  const state = { x, z: 0, heading: 0 };
  const car = new CarBody(physics, state);
  const poses = [];
  for (let i = 0; i < seconds / TICK_SECONDS; i++) {
    each(car, i, physics);
    if (!car.tumbling) state.z += speed * TICK_SECONDS;
    car.follow(state);
    physics.step();
    car.settle();
    const { pose } = car;
    Object.assign(state, { x: pose.x, z: pose.z, heading: pose.heading });
    poses.push({ ...pose, up: car.up, tumbling: car.tumbling });
  }
  return { car, poses, physics };
}
const highest = (poses) => Math.max(...poses.map(({ shift }) => shift.y));
const lowestUp = (poses) => Math.min(...poses.map(({ up }) => up));
const RAMP = { x: 0, z: 6, heading: 0, width: 3, length: 3, height: 0.8 };

describe("車の足まわり", () => {
  it("平らな道では、傾かず、決めた速さどおりに進む", () => {
    const { poses } = drive();
    assert.ok(Math.abs(poses.at(-1).z - 24) < 0.2, `${poses.at(-1).z}`);
    assert.ok(lowestUp(poses) > 0.995 && highest(poses.slice(30)) < 0.06, `${lowestUp(poses)} ${highest(poses)}`);
  });

  it("平らな所では、止まっていても走っていても、地面に沈まず、浮きもしない", () => {
    for (const speed of [0, 8, 16]) {
      const { poses } = drive({ speed });
      for (const { shift } of poses.slice(60)) assert.ok(Math.abs(shift.y) < 0.02, `${speed}: ${shift.y}`);
    }
  });

  it("坂をまっすぐ上ると前が上がって跳び、着地して走り続ける", () => {
    const { poses, car } = drive({ ramp: RAMP });
    assert.ok(highest(poses) > 0.6, `${highest(poses)}`);
    assert.ok(poses.some(({ rotation }) => rotation.x < -0.05));
    assert.equal(car.tumbling, false);
    assert.ok(poses.at(-1).up > 0.98 && poses.at(-1).z > 20, `${poses.at(-1).up} ${poses.at(-1).z}`);
  });

  it("片側だけ坂に乗り上げると、大きく傾く", () => {
    const { poses } = drive({ ramp: { ...RAMP, x: 1.7, height: 1 } });
    assert.ok(lowestUp(poses) < 0.9, `${lowestUp(poses)}`);
  });
});

describe("衝突の反動", () => {
  const hit = (speed) => drive({ speed: 0, seconds: 4, each: (car, i) => i === 60 && car.jolt({ x: 1, z: 0 }, speed) });

  it("弱く当たると揺れて、元に戻る", () => {
    const { car, poses } = hit(2);
    assert.ok(lowestUp(poses) < 0.999 && !poses.some((p) => p.tumbling), `${lowestUp(poses)}`);
    assert.ok(car.up > 0.99);
  });

  it("速い車に横から当てられると、横転する", () => {
    const { poses } = hit(9);
    assert.ok(poses.some((p) => p.tumbling), `${lowestUp(poses)}`);
  });
});

describe("横転した車", () => {
  const flipped = () => drive({ speed: 0, seconds: 5, each: (car, i) => {
    if (i !== 10) return;
    car.body.setTranslation({ x: 0, y: 1.5, z: 0 }, true);
    car.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
  } });

  it("ひっくり返って止まると、起こせるようになる", () => {
    const { car } = flipped();
    assert.ok(car.stuck, `${car.up}`);
  });

  it("起こすと、その場で車輪が地面に着き、また走れる", () => {
    const { car, physics } = flipped();
    const { x, z } = car.pose;
    car.right();
    for (let i = 0; i < 60; i++) {
      car.follow({ x, z: z + i * 5 * TICK_SECONDS, heading: car.pose.heading });
      physics.step();
      car.settle();
    }
    assert.ok(!car.tumbling && car.grounded && car.up > 0.98);
    assert.ok(car.pose.z > z + 4, `${car.pose.z}`);
  });

  it("転がる間も、建物の壁を抜けない", () => {
    const { poses } = drive({ speed: 0, seconds: 4, each: (car, i, physics) => {
      if (i === 0) physics.setWalls([{ minX: -10, maxX: 10, minZ: 4, maxZ: 5 }]);
      if (i !== 10) return;
      car.setTumbling(true);
      car.body.setLinvel({ x: 0, y: 2, z: 12 }, true);
      car.body.setAngvel({ x: 0, y: 0, z: 8 }, true);
    } });
    assert.ok(Math.max(...poses.map((p) => p.z)) < 4);
  });
});

describe("止めてある車の休み", () => {
  /** 休むまで置いた車と、その世界。go は、物を当てたり走らせたりしながら進める。 */
  function parked() {
    const physics = new Physics(BOUNDS);
    const state = { x: 0, z: 0, heading: 0.4 };
    const car = new CarBody(physics, state);
    const go = (seconds, each = () => {}) => {
      for (let t = 0; t < seconds; t += TICK_SECONDS) {
        each();
        physics.step((part, first) => (first ? car.follow(state, TICK_SECONDS, part) : car.keepOn(part)));
        car.settle();
      }
    };
    go(3);
    return { physics, state, car, go };
  }

  it("置いてしばらくすると休み、休んでいる間も、沈まず傾かず同じ所にある", () => {
    const { car, go } = parked();
    assert.ok(car.resting);
    const before = car.pose;
    go(5);
    assert.ok(car.resting);
    assert.deepEqual(car.pose, before);
    assert.ok(Math.abs(before.shift.y) < 0.02 && car.up > 0.999, `${before.shift.y} ${car.up}`);
  });

  it("走り出すと、その刻みから進む", () => {
    const { car, state, go } = parked();
    go(TICK_SECONDS / 2, () => (state.z += 0.1));
    assert.ok(!car.resting);
    assert.ok(Math.abs(car.pose.z - 0.1) < 0.01, `${car.pose.z}`);
  });

  it("飛んできた重い物が当たると、起きて揺れ、また休む", () => {
    const { car, physics, go } = parked();
    const crate = physics.addLoose({ shape: "box", half: [0.3, 0.3, 0.3], mass: 120 }, { x: 3, y: 0.7, z: 0 });
    crate.setLinvel({ x: -9, y: 0, z: 0 }, true);
    let woke = false;
    let tilted = 1;
    go(1, () => {
      woke ||= !car.resting;
      tilted = Math.min(tilted, car.up);
    });
    assert.ok(woke && tilted < 0.9999, `${woke} ${tilted}`);
    go(4);
    assert.ok(car.resting && car.up > 0.99, `${car.resting} ${car.up}`);
  });

  // 人が車で止まるのは、車の置き場所（state）を見る町の当たりの計算の役目で、物理では当たらない
  it("人が車体に重なる所まで来ても、休んだまま動かない", () => {
    const { car, physics, go } = parked();
    const before = car.pose;
    let x = 3;
    go(3, () => physics.movePeople([{ key: "歩く人", x: (x = Math.max(0.9, x - 0.05)), y: 0, z: 0, r: 0.35, mass: 32 }]));
    assert.ok(car.resting);
    assert.deepEqual(car.pose, before);
    assert.equal(physics.heldBack("歩く人"), null);
  });

  it("ぶつけられた反動でも起きる", () => {
    const { car, go } = parked();
    car.jolt({ x: 1, z: 0 }, 3);
    let lowest = 1;
    go(1, () => (lowest = Math.min(lowest, car.up)));
    assert.ok(lowest < 0.999, `${lowest}`);
  });
});
