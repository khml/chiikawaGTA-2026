import assert from "node:assert/strict";
import { before, test } from "node:test";
import * as THREE from "three";
import * as AREAS from "../src/areas/index.js";
import { Car } from "../src/car.js";
import { CAR_TYPES, plainStyle, topSpeedOf } from "../src/car-types.ts";
import { Destruction } from "../src/destruction.ts";
import { create as createLoose } from "../src/features/loose.js";
import { resolvePosition } from "../src/movement.ts";
import { loadPhysics } from "../src/physics.ts";
import { PASSAGE_HALF } from "../src/scenery.ts";
import { slide } from "../src/shove.ts";
import { createDriving } from "../src/town/driving.js";
import { Traffic } from "../src/traffic.ts";
import { BOULEVARD_BOOST } from "../src/tuning.ts";
import { CAR_RADIUS, carCircles } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const DT = 1 / 60;
const EAST = Math.PI / 2;
const world = createWorld(Object.values(AREAS));
const meadow = world.areas.find((area) => area.id === "meadow");
const { z: MIDDLE } = meadow.outskirts.reserved.boulevard.from;
const KINDS = Object.keys(CAR_TYPES).flatMap((type) => [false, true].map((turbo) => ({ type, turbo })));

// 当て方を総当たりすると2分を超えるので、ふだんは代表の組だけにする。LONG=1 で全部を流す
const LONG = !!process.env.LONG;
// 当てる組の車は、上限の速さ、ふつうの車、いちばん重い車
const HITTERS = LONG ? KINDS : [
  { type: "hayate", turbo: true }, { type: "standard", turbo: false }, { type: "nimotsu", turbo: false },
];
const ANGLES = Array.from({ length: LONG ? 16 : 8 }, (_, k) => k);
const angleOf = (k) => (k / ANGLES.length) * Math.PI * 2;

/** ゲームと同じ順で、運転、押された車の滑り、町の車を1コマずつ進める。 */
function game({ type = "standard", turbo = false, x, z, heading = EAST, speed = 0, extra = [], traffic } = {}) {
  const car = new Car("#ffffff", x, z, heading);
  car.setStyle({ ...plainStyle(), type });
  car.topSpeed = topSpeedOf(car.traits, turbo);
  Object.assign(car.state, { speed });
  const destruction = new Destruction();
  destruction.register(["bush"]);
  const walls = [...meadow.obstacles, ...extra];
  const obstacles = () => destruction.standing(walls);
  const crew = { driving: car, seated: [], parked: [], bounds: world.bounds, leaving: false, getOff() {} };
  const step = createDriving({
    crew, around: { world, obstacles, obstaclesNear: obstacles, near: traffic ? [{ traffic }] : [] }, spare: null, destruction,
    shake: { hit() {} }, listener: { emit() {} }, hud: { announce() {} },
    view: { sinceDrag: 0, yaw: 0, distance: 10 }, held: { forward: true },
  });
  return {
    car, destruction, obstacles,
    top: Math.min(car.topSpeed * BOULEVARD_BOOST.ratio, BOULEVARD_BOOST.max),
    tick() {
      step(DT);
      if (!traffic) return;
      slide(traffic.cars, DT, [...obstacles(), ...car.circles], world.bounds);
      traffic.update(DT, car.circles, car.state, obstacles(), world.bounds, () => true);
    },
  };
}

const run = (g, seconds, each = () => {}) => {
  for (let i = 0; i < seconds / DT; i++) {
    g.tick();
    each(i);
  }
};
const runUntil = (g, done) => {
  for (let i = 0; i < 1200 && !done(); i++) g.tick();
  assert.ok(done(), `${g.car.state.x} ${g.car.state.z}`);
};

test("大通りでは、どの車もターボの有無にかかわらず、決めた倍率と上限までの速さが出る", () => {
  for (const { type, turbo } of KINDS) {
    const g = game({ type, turbo, x: -31, z: MIDDLE + 2.5 });
    runUntil(g, () => g.car.state.x > 20);
    assert.ok(Math.abs(g.car.state.speed - g.top) < 1e-9, `${type} ${turbo} ${g.car.state.speed}/${g.top}`);
    assert.ok(g.car.state.speed <= BOULEVARD_BOOST.max && g.car.state.speed > g.car.topSpeed * 1.2);
  }
});

test("大通りの東西の範囲を出ると、元の最高速へ戻る", () => {
  for (const { type, turbo } of KINDS) {
    for (const way of [1, -1]) {
      const g = game({ type, turbo, x: way * 20, z: MIDDLE, heading: way * EAST });
      Object.assign(g.car.state, { speed: g.top });
      runUntil(g, () => Math.abs(g.car.state.x) > BOULEVARD_BOOST.reach);
      run(g, 1.2);
      assert.ok(g.car.state.speed <= g.car.topSpeed + 1e-9, `${type} ${turbo} ${way} ${g.car.state.speed}`);
    }
  }
});

test("大通りの外と、大通りでない道とほかのエリアでは、速さは変わらない", () => {
  const places = [
    ["南の道の上", 0, meadow.nodes.south.z], ["大通りの北の草地", 0, MIDDLE - 7],
    ["大通りの南の草地", -10, MIDDLE + 7], ["真ん中の町", 0, 0],
    ...world.areas.filter((area) => area !== meadow).map((area) => [area.name, area.center.x, area.center.z]),
  ];
  for (const [name, x, z] of places) {
    const g = game({ x, z });
    g.tick();
    assert.equal(g.car.boost, 1, name);
  }
});

test("大通りの速さで当たっても、傷みは元の最高速で当たった分まで", () => {
  const g = game({ x: -12, z: MIDDLE, extra: [{ x: -6, z: MIDDLE, r: 0.5 }] });
  Object.assign(g.car.state, { speed: g.top });
  run(g, 0.5);
  const slow = game({ x: 0, z: 0, extra: [] });
  slow.car.damage.apply([{ target: {}, impact: slow.car.topSpeed, broke: false }], slow.car.topSpeed);
  assert.equal(g.car.damage.amount, slow.car.damage.amount);
});

/**
 * target へ、向きと横のずれを変えて大通りの最高速で当てる。
 * 始める場所がすでに何かに重なる組は除き、当てられた組の数を返す。
 */
function volley(target, each, { extra = [], distance = 4 } = {}) {
  const offsets = LONG ? [-1.2, -0.7, -0.2, 0, 0.2, 0.7, 1.2] : [-0.7, 0, 0.7];
  let tried = 0;
  for (const { type, turbo } of HITTERS) {
    for (const k of ANGLES) {
      for (const offset of offsets) {
        const heading = angleOf(k);
        const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
        const x = target.x - fx * distance + fz * offset;
        const z = target.z - fz * distance - fx * offset;
        const g = game({ type, turbo, x, z, heading, extra });
        const clear = carCircles(g.car.state).every((c) => {
          const free = resolvePosition(c, g.obstacles(), world.bounds, CAR_RADIUS);
          return Math.hypot(free.x - c.x, free.z - c.z) < 1e-6;
        });
        if (!clear) continue;
        Object.assign(g.car.state, { speed: g.top });
        tried++;
        each(g, `${type} ${turbo} 向き${k} ずれ${offset}`);
      }
    }
  }
  // 重なった始まりを除くので、置き場所によっては半分ほどになる
  assert.ok(tried > (HITTERS.length * ANGLES.length * offsets.length) / 3, `${tried}`);
  return tried;
}

/** 線分 a-b と点 p の距離。1コマの間にすり抜けていないかを見る。 */
function toSegment(p, a, b) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

const posts = [
  ...meadow.outskirts.signalPosts.map((p, i) => [`信号の柱${i}`, p]),
  ...meadow.outskirts.lamps.filter(({ z }) => z < MIDDLE + 8).map((p, i) => [`大通りの街灯${i}`, p]),
];
for (const [name, post] of posts) {
  test(`${name}は、どの角度で当てても重ならず、すり抜けられない`, () => {
    volley(post, (g, label) => {
      let before = carCircles(g.car.state);
      run(g, 0.8, () => {
        const now = carCircles(g.car.state);
        now.forEach((c, i) => assert.ok(toSegment(post, before[i], c) > post.r + CAR_RADIUS - 0.05,
          `${label} ${toSegment(post, before[i], c)}`));
        before = now;
      });
    });
  });
}

test("大通りの茂みは、壊れずには通り抜けられず、壊したら記録が残る", () => {
  const bush = { x: -8, z: MIDDLE, r: 0.6, kind: "bush", id: "test:bush" };
  let broke = 0;
  const tried = volley(bush, (g, label) => {
    let before = carCircles(g.car.state);
    run(g, 0.8, () => {
      const now = carCircles(g.car.state);
      if (!g.destruction.isBroken(bush.id)) {
        now.forEach((c, i) => assert.ok(toSegment(bush, before[i], c) > bush.r + CAR_RADIUS - 0.05, label));
      }
      before = now;
    });
    if (g.destruction.isBroken(bush.id)) broke++;
  }, { extra: [bush] });
  assert.ok(broke > tried / 2, `${tried} ${broke}`);
});

const overlapOf = (a, b) => Math.max(0, ...carCircles(a).flatMap((p) =>
  carCircles(b).map((q) => p.r + q.r - Math.hypot(p.x - q.x, p.z - q.z))));

test("大通りの町の車にどの角度で当てても、重なりは浅くすぐ離れ、押された車は壁を抜けず囲いを出ない", () => {
  const lanes = ["northwest north", "north northwest"];
  let [tried, deepest, longest, pushed] = [0, 0, 0, 0];
  const offsets = LONG ? [-1.2, -0.5, 0, 0.5, 1.2] : [-0.5, 0.5];
  // 町の車を走らせる分だけ重いので、ふだんは速い2組にする
  const hitters = LONG ? HITTERS : HITTERS.slice(0, 2);
  for (const name of lanes) {
    for (const { type, turbo } of hitters) {
      for (const k of ANGLES) {
        for (const offset of offsets) {
          const traffic = new Traffic(meadow, 1);
          const [other] = traffic.cars;
          traffic.putOn(other, traffic.lanes.find(({ from, to }) => `${from} ${to}` === name));
          const heading = angleOf(k);
          const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
          const g = game({ type, turbo, heading, traffic,
            x: other.x - fx * 4.5 + fz * offset, z: other.z - fz * 4.5 - fx * offset });
          if (overlapOf(g.car.state, other) > 0) continue;
          Object.assign(g.car.state, { speed: g.top });
          const label = `${name} ${type} ${turbo} 向き${k} ずれ${offset}`;
          let frames = 0;
          let hit = false;
          run(g, 1.5, () => {
            const overlap = overlapOf(g.car.state, other);
            deepest = Math.max(deepest, overlap);
            frames = overlap > 0.02 ? frames + 1 : 0;
            longest = Math.max(longest, frames);
            assert.ok(overlap <= 0.5 && frames <= 10, `${label} ${overlap} ${frames}`);
            hit ||= Boolean(other.push);
            for (const c of carCircles(other)) {
              const free = resolvePosition(c, g.obstacles(), world.bounds, CAR_RADIUS);
              assert.ok(Math.hypot(free.x - c.x, free.z - c.z) < 0.1, `${label} (${c.x}, ${c.z})`);
            }
          });
          tried++;
          if (hit) pushed++;
        }
      }
    }
  }
  const all = lanes.length * hitters.length * ANGLES.length * offsets.length;
  assert.ok(tried > all / 2 && pushed > all / 5, `${tried} ${pushed} ${deepest} ${longest}`);
});

test("大通りの端と北の縁へ向けて走り続けても、囲いを出ない", () => {
  const starts = [
    ...[-EAST, -EAST - 0.3, -EAST + 0.3].map((heading) => ({ x: -25, z: MIDDLE, heading })),
    ...[EAST, EAST - 0.3, EAST + 0.3].map((heading) => ({ x: 25, z: MIDDLE, heading })),
    ...[-30, -20, -10, 8, 30].flatMap((x) => [2.3, Math.PI, 3.9].map((heading) => ({ x, z: MIDDLE, heading }))),
  ];
  for (const { type, turbo } of HITTERS) {
    for (const start of starts.filter((_, i) => LONG || i % 2 === 0)) {
      const g = game({ type, turbo, ...start });
      Object.assign(g.car.state, { speed: g.top });
      run(g, 4, () => {
        for (const c of carCircles(g.car.state)) {
          const free = resolvePosition(c, g.obstacles(), world.bounds, CAR_RADIUS);
          assert.ok(Math.hypot(free.x - c.x, free.z - c.z) < 0.1, `${type} ${turbo} ${start.x} ${start.heading}`);
          // 北の出口の通路は、となりのエリアへ続く
          assert.ok(Math.abs(c.x) < meadow.half && (Math.abs(c.z) < meadow.half || Math.abs(c.x - meadow.nodes.north.x) < PASSAGE_HALF), `${c.x} ${c.z}`);
        }
      });
    }
  }
});

before(loadPhysics);

/** 壁へ当たった反動で、車体の上向きがいちばん寝たときの値。 */
async function recoil(type, impact = 6, overspeed = 1, lasting = []) {
  const car = new Car("#ffffff", 0, 0, 0);
  car.setStyle({ ...plainStyle(), type });
  const town = {
    bounds: [{ minX: -50, maxX: 50, minZ: -50, maxZ: 50 }], areas: [], world: { river: false }, scene: new THREE.Scene(), propBreak: {},
    debris: { moveWith() {} }, destruction: { standing: (o) => o }, solids: [], characters: [], cars: [car],
    driving: car, seated: [], leader: { position: { x: 0, z: 0 } }, movers: () => [],
  };
  const loose = await createLoose(town);
  const step = () => loose.step(DT, {});
  for (let i = 0; i < 60; i++) step();
  car.overspeed = overspeed;
  car.state.hits = [{ target: {}, impact, direction: { x: 1, z: 0 }, broke: false }];
  let lowest = 1;
  step();
  for (const weaker of lasting) {
    car.state.hits = [{ target: {}, impact: weaker, direction: { x: 1, z: 0 }, broke: false }];
    step();
    lowest = Math.min(lowest, loose.bodies.get(car).up);
  }
  car.state.hits = [];
  for (let i = 0; i < 60; i++) {
    step();
    lowest = Math.min(lowest, loose.bodies.get(car).up);
  }
  return lowest;
}

test("重い車ほど、ぶつかった反動で車体が傾かない", async () => {
  const types = Object.keys(CAR_TYPES).sort((a, b) => CAR_TYPES[a].weight - CAR_TYPES[b].weight);
  const ups = [];
  for (const type of types) ups.push(await recoil(type));
  ups.slice(1).forEach((up, i) => assert.ok(up > ups[i], `${types[i + 1]} ${ups}`));
});

test("こすれて続いた当たりは、いちばん強い1回分だけ車体を傾ける", async () => {
  // 時速30kmほどで、止まっているバスの角にこすれたときの強さ
  const scraped = await recoil("standard", 3.9, 1, [2.6, 1.7, 1.2]);
  assert.ok(scraped > 0.8, `上向き${scraped}`);
  assert.ok(Math.abs(scraped - await recoil("standard", 3.9)) < 0.02);
});

test("大通りで増した速さの分は、反動に入れない。横転しやすくならない", async () => {
  const g = game({ x: -10, z: MIDDLE });
  Object.assign(g.car.state, { speed: g.top });
  g.tick();
  assert.equal(g.car.overspeed, BOULEVARD_BOOST.ratio);
  assert.equal(await recoil("standard", 9, BOULEVARD_BOOST.ratio), await recoil("standard", 9 / BOULEVARD_BOOST.ratio));
});
