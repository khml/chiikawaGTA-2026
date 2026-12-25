import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { heightAt, HOLLOW, KNOLL, TOP } from "../src/areas/_slope/hills.ts";
import { slope } from "../src/areas/_slope/area.ts";
import { meadow } from "../src/areas/meadow/area.ts";
import * as AREAS from "../src/areas/index.js";
import { Vector3 } from "three";
import { CarBody, REST_HEIGHT } from "../src/car-body.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { loadPhysics, Physics } from "../src/physics.ts";
import { CAR_CLIMB, clearHeight, climbStep, groundAt, gradeAlong, tooSteep, useGround, WALK_CLIMB } from "../src/terrain.ts";
import { COARSE_TICK_SECONDS, TICK_SECONDS } from "../src/ticks.ts";
import { CAR_RADIUS, collideCar, driveCar, MAX_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld([meadow, slope]);
const area = world.areas[1];
const { center } = area;
/** エリアの中心から見た位置を、町の座標にする。 */
const at = (x, z) => ({ x: center.x + x, z: center.z + z });
const height = ({ x, z }) => groundAt(x, z);

before(async () => {
  await loadPhysics();
  useGround(world.heightAt);
});
after(() => useGround(null));

describe("試しの坂の地形", () => {
  it("ゆるい坂、急な坂、崖、くぼみ、車では上れない丘がある", () => {
    const grade = (p, dx, dz) => gradeAlong(p.x, p.z, dx, dz);
    assert.ok(grade(at(-20, 0), 0, -1) < 0.2);
    assert.ok(grade(at(20, -1), 0, -1) > 0.3 && grade(at(20, -1), 0, -1) < CAR_CLIMB);
    assert.ok(grade(at(0, -2.3), 0, -1) > WALK_CLIMB * 3);
    assert.ok(height(at(HOLLOW.x, HOLLOW.z)) < TOP - 1);
    const side = grade(at(KNOLL.x - KNOLL.r / 2, KNOLL.z), 1, 0);
    assert.ok(side > CAR_CLIMB && side < WALK_CLIMB, `${side}`);
  });

  it("町との通路は平らで、町の道はすべて車で上れる傾き", () => {
    for (const points of [...area.passages, ...world.areas[0].passages]) {
      for (const p of points) assert.ok(height(p) < 0.01, `${p.x} ${p.z}`);
    }
    for (const { points } of area.roads) {
      for (const [i, p] of points.entries()) {
        if (i) assert.ok(!tooSteep(points[i - 1].x, points[i - 1].z, p.x, p.z, CAR_CLIMB), `${p.x} ${p.z}`);
      }
    }
  });
});

const STEP = 0.4;
/** 囲いの中の格子のうち、半径 r の体を置ける所。 */
function cells(r) {
  const found = new Map();
  const count = Math.round(52 / STEP);
  for (let i = 0; i <= count; i++) {
    for (let k = 0; k <= count; k++) {
      const [x, z] = [i * STEP - 26, k * STEP - 26];
      if ((x / 26) ** 4 + (z / 26) ** 4 > 1) continue;
      const p = at(x, z);
      const q = resolvePosition(p, area.obstacles, world.bounds, r);
      if (Math.hypot(p.x - q.x, p.z - q.z) < 1e-6) found.set(`${i},${k}`, { ...p, i, k });
    }
  }
  return found;
}

const PEDALS = [{ forward: true }, { back: true }, { forward: true, left: true }, { back: true, left: true },
  { forward: true, right: true }, { back: true, right: true }];

/** 1秒ずつの操作をつないで、start から 5m 離れられるか。 */
function canLeave(start) {
  const queue = [start];
  const seen = new Set();
  for (let n = 0; n < queue.length && n < 400; n++) {
    for (const input of PEDALS) {
      let car = queue[n];
      for (let t = 0; t < 60; t++) car = collideCar(driveCar(car, input, TICK_SECONDS), area.obstacles, world.bounds);
      if (Math.hypot(car.x - start.x, car.z - start.z) > 5) return true;
      const key = `${Math.round(car.x * 2)},${Math.round(car.z * 2)},${Math.round(car.heading * 3)}`;
      if (!seen.has(key)) queue.push(car);
      seen.add(key);
    }
  }
  return false;
}

/** 道まで、上れない坂を通らずに行けない所。 */
function stranded(r, limit) {
  const all = cells(r);
  const home = [...all.values()].filter((p) => area.distanceToRoad(p) < 1);
  const reached = new Set(home);
  const queue = [...home];
  // 道の側から逆向きにたどるので、調べるのは to から見て from へ行けるか
  for (const to of queue) {
    for (let di = -1; di <= 1; di++) {
      for (let dk = -1; dk <= 1; dk++) {
        const from = all.get(`${to.i + di},${to.k + dk}`);
        if (!from || reached.has(from) || tooSteep(from.x, from.z, to.x, to.z, limit)) continue;
        reached.add(from);
        queue.push(from);
      }
    }
  }
  return [...all.values()].filter((p) => !reached.has(p)).map((p) => [p.x - center.x, p.z - center.z, height(p)].map((n) => n.toFixed(1)).join(" "));
}

describe("坂や崖のどこにいても", () => {
  it("歩いて道へ戻れる", () => {
    assert.deepEqual(stranded(BODY_RADIUS, WALK_CLIMB), []);
  });

  it("車で道へ戻れる", () => {
    assert.deepEqual(stranded(CAR_RADIUS, CAR_CLIMB), []);
  });

  it("どの向きに停まった車も、前後の切り返しで、その場から離れられる", () => {
    const stuck = [];
    for (const [key, p] of cells(1.6)) {
      const [i, k] = key.split(",").map(Number);
      if (i % 5 || k % 5) continue;
      for (let turn = 0; turn < 8; turn++) {
        if (!canLeave({ ...p, heading: (turn * Math.PI) / 4, speed: 0, steer: 0 })) {
          stuck.push(`${(p.x - center.x).toFixed(1)} ${(p.z - center.z).toFixed(1)} ${turn}`);
        }
      }
    }
    assert.deepEqual(stuck, []);
  });

  it("くぼみの底からは、東へ歩いて出られる", () => {
    let p = at(HOLLOW.x, HOLLOW.z);
    for (let i = 0; i < 600; i++) p = climbStep(p, { x: p.x + 0.015, z: p.z });
    assert.ok(height(p) > TOP - 0.05 && p.x > center.x + HOLLOW.x + HOLLOW.far - 1, `${height(p)}`);
  });
});

/** 車の計算だけで、seconds だけ走らせる。 */
function run(from, input, seconds, each = () => {}) {
  let car = { speed: 0, steer: 0, ...from };
  for (let i = 0; i < seconds / TICK_SECONDS; i++) {
    car = driveCar(car, input, TICK_SECONDS);
    each(car);
  }
  return car;
}
const NORTH = Math.PI;
const SOUTH = 0;

describe("坂を走る車", () => {
  const gentle = { ...at(-20, 8), heading: NORTH };
  const flat = { ...at(0, 20), heading: Math.PI / 2 };
  const speedAfter = (from) => run(from, { forward: true }, 2.5).speed;

  it("上りは平らな道より遅く、下りは速い", () => {
    const up = speedAfter(gentle);
    const down = speedAfter({ ...at(-20, -10), heading: SOUTH });
    const level = speedAfter(flat);
    assert.ok(up < level - 0.5 && down > MAX_SPEED + 0.5, `${up} ${level} ${down}`);
  });

  it("急な坂も、止まった所から上れる", () => {
    const car = run({ ...at(20, 1), heading: NORTH }, { forward: true }, 4);
    assert.ok(height(car) > TOP - 0.1, `${height(car)}`);
  });

  it("坂の途中でブレーキをかけると止まり、手を離してもそのまま", () => {
    const stopped = run(run({ ...at(20, 1), heading: NORTH }, { forward: true }, 1), { brake: true }, 1);
    const still = run(stopped, {}, 2);
    assert.equal(still.speed, 0);
    assert.deepEqual([still.x, still.z], [stopped.x, stopped.z]);
  });

  it("崖へ正面から向かうと手前で止まり、下がれば離れられる", () => {
    const car = run({ ...at(0, 5), heading: NORTH }, { forward: true }, 3);
    assert.equal(car.speed, 0);
    assert.ok(height(car) < 0.05 && car.z > center.z - 2, `${car.z - center.z}`);
    assert.ok(run(car, { back: true }, 2).z > car.z + 1);
  });

  it("崖からは、走って下りられる", () => {
    const car = run({ ...at(0, -8), heading: SOUTH }, { forward: true }, 2);
    assert.ok(height(car) < 0.05, `${height(car)}`);
  });
});

/** features/loose.js と同じ順で、物理の車と組にして走らせる。 */
function simulate(from, input, seconds, tick = TICK_SECONDS, land = { bounds: world.bounds, area }) {
  const physics = new Physics(land.bounds);
  physics.seconds = tick;
  physics.addTerrain(land.area);
  let state = { speed: 0, steer: 0, ...from };
  const body = new CarBody(physics, state);
  const poses = [];
  for (let i = 0; i < seconds / tick; i++) {
    state = driveCar(state, typeof input === "function" ? input(i * tick, state) : input, tick);
    physics.step((part, first) => (first ? body.follow(state, tick, part) : body.keepOn(part)));
    body.settle();
    const { x, z, heading, shift } = body.pose;
    if (Math.hypot(x - state.x, z - state.z) > 0.02) state = { ...state, x, z, speed: state.speed * 0.85 };
    poses.push({ x, z, heading, shift, y: shift.y, up: body.up, tumbling: body.tumbling, body: body.body.translation(), nose: body.body.rotation() });
  }
  return { body, poses, state, physics };
}

const TIRES = [[-0.62, 0.8], [0.62, 0.8], [-0.62, -0.8], [0.62, -0.8]];
/** 4つのタイヤのうち、地面からいちばん深く下がった所の高さ。負なら沈んで見える。 */
const sunk = ({ x, z, shift, nose }) => Math.min(...TIRES.map(([left, front]) => {
  const tire = new Vector3(left, 0, front).applyQuaternion(nose).add({ x: x + shift.x, y: shift.y, z: z + shift.z });
  return tire.y - height(tire);
}));

describe("物理の車と坂", () => {
  it("止めておくと、その場の地面の高さに乗る", () => {
    for (const p of [at(-20, 0), at(20, -1), at(0, -10), at(HOLLOW.x + 4, HOLLOW.z), at(0, 20)]) {
      const last = simulate({ ...p, heading: SOUTH }, {}, 3).poses.at(-1);
      assert.ok(Math.abs(last.body.y - height(p) - REST_HEIGHT) < 0.2, `${p.x - center.x} ${p.z - center.z}: ${last.body.y} ${height(p)}`);
    }
  });

  it("ゆるい坂を上ると、坂に沿って前が上がり、上の台地へ着く", () => {
    const { poses } = simulate({ ...at(-20, 12), heading: NORTH }, { forward: true }, 5);
    // 車体の前（+Z）の、上向きの成分
    const rise = ({ nose: { x, y, z, w } }) => 2 * (y * z - w * x);
    assert.ok(poses.slice(60, 180).every((p) => rise(p) > 0.05), `${poses.slice(60, 180).map(rise)}`);
    assert.ok(poses.every((p) => !p.tumbling) && poses.at(-1).y > TOP - 0.2, `${poses.at(-1).y}`);
  });

  for (const [name, tick] of [["いつもの刻み", TICK_SECONDS], ["遅い機器の粗い刻み", COARSE_TICK_SECONDS]]) it(`${name}で急な坂を上り下りしても、横転せず、足まわりが地面に着いている`, () => {
    for (const from of [{ ...at(20, 8), heading: NORTH }, { ...at(20, -10), heading: SOUTH }]) {
      const { poses, body } = simulate(from, (t) => (t < 2.5 ? { forward: true } : { brake: true }), 4, tick);
      assert.ok(poses.every((p) => !p.tumbling), "横転した");
      assert.ok(body.grounded && Math.abs(poses.at(-1).y - height(poses.at(-1))) < 0.25, `${poses.at(-1).y} ${height(poses.at(-1))}`);
    }
  });

  it("坂を上り下りしても、曲がりながら下っても、タイヤが地面に沈んで見えない", () => {
    for (const [from, input, seconds] of [
      [{ ...at(-20, 12), heading: NORTH }, { forward: true }, 5],
      [{ ...at(20, -10), heading: SOUTH }, { forward: true }, 5],
      // これより長いと、坂を下り終えて囲いに着く
      [{ ...at(20, -10), heading: SOUTH }, { forward: true, left: true }, 2],
    ]) {
      const { poses } = simulate(from, input, seconds);
      const deepest = Math.min(...poses.slice(60).map(sunk));
      assert.ok(deepest > -0.05, `${deepest}`);
    }
  });

  it("崖から落ちたら、下で走り続けるか、起こして走り出せる", () => {
    const { poses, body, state, physics } = simulate({ ...at(0, -9), heading: SOUTH }, (t) => (t < 1.5 ? { forward: true } : {}), 6);
    assert.ok(poses.at(-1).z > center.z - 1, `${poses.at(-1).z - center.z}`);
    if (body.tumbling) body.right();
    let car = { ...state, ...body.pose, speed: 0 };
    const began = car.z;
    for (let i = 0; i < 120; i++) {
      car = driveCar(car, { forward: true }, TICK_SECONDS);
      body.follow(car);
      physics.step();
      body.settle();
    }
    assert.ok(!body.tumbling && Math.abs(body.pose.z - began) > 2, `${body.pose.z - began}`);
  });
});

describe("山の道を走る車", () => {
  const town = createWorld(Object.values(AREAS));
  const mountain = town.areas.find(({ id }) => id === "mountain");
  // 道は、ふもとの入口から頂上を回って戻る順に書いてある
  const loop = mountain.roads.flatMap(({ points }) => points);
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  before(() => useGround(town.heightAt));
  after(() => useGround(world.heightAt));

  /** 道の少し先へハンドルを向け続けて、cruise の速さまで踏む。reached は、道のどこまで来たか。 */
  function follow(route, cruise) {
    const driver = { reached: 0 };
    driver.input = (_, car) => {
      while (driver.reached < route.length - 1 && gap(car, route[driver.reached]) < 3.5) driver.reached++;
      const aim = route[driver.reached];
      const off = Math.atan2(aim.x - car.x, aim.z - car.z) - car.heading;
      const turn = Math.atan2(Math.sin(off), Math.cos(off));
      if (driver.reached === route.length - 1 && gap(car, aim) < 4) return { brake: true };
      return { forward: car.speed < cruise, steer: Math.max(-1, Math.min(1, turn * 2)) };
    };
    return driver;
  }

  for (const [pace, cruise] of [["ゆっくり", 3.5], ["踏み続けて", MAX_SPEED]]) {
    for (const [name, tick] of [["いつもの刻み", TICK_SECONDS], ["粗い刻み", COARSE_TICK_SECONDS]]) {
      it(`${name}で、頂上への道を${pace}両回りに上り下りしても、タイヤが地面に5cmより深く沈んで見えない`, () => {
        for (const route of [loop, [...loop].reverse()]) {
          assert.ok(route.every((p, i) => !i || gap(p, route[i - 1]) < 4), "道の点が、つながった順に並んでいない");
          const [start, next] = [route[0], route[3]];
          const driver = follow(route, cruise);
          const from = { ...start, heading: Math.atan2(next.x - start.x, next.z - start.z) };
          const { poses } = simulate(from, driver.input, 90, tick, { bounds: town.bounds, area: mountain });
          assert.equal(driver.reached, route.length - 1, `道を回りきれない ${driver.reached}/${route.length}`);
          assert.ok(Math.max(...poses.map(height)) > 8, "頂上まで上っていない");
          assert.ok(poses.every((p) => !p.tumbling), "横転した");
          const deepest = Math.min(...poses.slice(Math.round(1 / tick)).map(sunk));
          assert.ok(deepest > -0.05, `${deepest}`);
        }
      });
    }
  }
});

describe("坂のカメラ", () => {
  it("どの向きから見ても、地面の中に入らない", () => {
    for (const [, p] of cells(BODY_RADIUS)) {
      if ((p.i % 4) || (p.k % 4)) continue;
      const target = { ...p, y: height(p) + 0.75 };
      for (let turn = 0; turn < 16; turn++) {
        for (const [distance, pitch] of [[4.2, 0.1], [8.7, 0.32], [3, 0.8]]) {
          const yaw = (turn * Math.PI) / 8;
          const camera = {
            x: p.x + Math.sin(yaw) * Math.cos(pitch) * distance, y: target.y + Math.sin(pitch) * distance,
            z: p.z + Math.cos(yaw) * Math.cos(pitch) * distance,
          };
          const y = clearHeight(camera, target);
          assert.ok(y >= height(camera) + 0.3 && y >= camera.y, `${p.x} ${p.z} ${turn}: ${y} ${height(camera)}`);
        }
      }
    }
  });
});

describe("平らな地面では", () => {
  it("坂の計算を通しても、車の動きは通さないときと同じ", () => {
    const drive = () => {
      let car = { x: 0, z: 0, heading: 0.4, speed: 0, steer: 0 };
      for (let i = 0; i < 600; i++) {
        const input = i < 300 ? { forward: true, left: i > 100 && i < 200 } : i < 400 ? {} : { back: true, right: true };
        car = driveCar(car, input, TICK_SECONDS);
      }
      return car;
    };
    useGround(null);
    const plain = drive();
    useGround(() => 0);
    const measured = drive();
    useGround(world.heightAt);
    assert.deepEqual(measured, plain);
  });
});

