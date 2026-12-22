import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { resolvePosition } from "../src/movement.js";
import { shove, slide } from "../src/shove.js";
import { Traffic, TRAFFIC_SPEED } from "../src/traffic.js";
import { CAR_RADIUS, carCircles, collideCar, driveCar, ownedCircles, TURBO_SPEED } from "../src/vehicle.js";
import { isInPath, Villagers } from "../src/villagers.js";
import { createWorld } from "../src/world.js";

const DT = 1 / 60;
const OPEN = 1000;
const world = createWorld(Object.values(AREAS));
const parked = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
const still = (x, z, heading = 0) => ({ x, z, heading, speed: 0 });
const circlesOf = (owner) => ownedCircles(carCircles(owner.state ?? owner), "trafficCar", owner);
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** プレイヤーの車と、押される車たちを1コマ進める。 */
function tick(game, input) {
  const { walls = [], bounds = OPEN, others } = game;
  const solid = [...walls, ...others.flatMap(circlesOf)];
  game.player = collideCar(driveCar(game.player, input, DT, TURBO_SPEED), solid, bounds, undefined,
    (contact, speed) => contact.target.owner && shove(contact, speed, walls, bounds, others.filter((o) => o !== contact.target.owner).flatMap(circlesOf)));
  slide(others, DT, [...walls, ...carCircles(game.player)], bounds);
}

function run(game, input, seconds, each) {
  for (let t = 0; t < seconds; t += DT) {
    tick(game, input);
    each?.();
  }
  return game;
}

/** 正面の車へ speed でぶつかるまで進める。ぶつかったコマで止まる。 */
function crash(speed, target = still(0, 6), extra = {}) {
  const game = { player: { ...parked, speed }, others: [target], ...extra };
  for (let t = 0; t < 4 && !game.player.hits?.length; t += DT) {
    // 惰性の減速で、ねらった速さを下回らないようにする
    game.player = { ...game.player, speed };
    tick(game, {});
  }
  return game;
}

// 距離はチケットの目安。±30%に入ればよい
for (const [speed, distance] of [[8, 2.5], [4, 1]]) {
  test(`秒速${speed}mで正面から当たると、相手は約${distance}mすべって止まる`, () => {
    const target = still(0, 6);
    const game = run(crash(speed, target), { brake: true }, 3);
    const slid = target.z - 6;
    assert.ok(slid >= distance * 0.7 && slid <= distance * 1.3, `${slid}`);
    const rest = target.z;
    run(game, {}, 1);
    assert.equal(target.z, rest);
  });
}

test("最高速で正面から当たっても、自分の速さは6割以上残り、走り続けられる", () => {
  const game = crash(8);
  assert.ok(game.player.speed >= 8 * 0.6 && game.player.speed < 8 * 0.8, `${game.player.speed}`);
  let slowest = Infinity;
  run(game, { forward: true }, 2, () => (slowest = Math.min(slowest, game.player.speed)));
  assert.ok(slowest >= 8 * 0.6, `${slowest}`);
});

test("端に当たった相手は車体が回り、真ん中に当たった相手は回らない", () => {
  const turned = (x) => {
    const target = still(x, 6);
    run(crash(8, target), { brake: true }, 2);
    return Math.abs(target.heading);
  };
  assert.ok(turned(0) < 0.01, `${turned(0)}`);
  assert.ok(turned(1.2) > 0.2, `${turned(1.2)}`);
});

test("秒速1.5m未満でゆっくり触れると、触れている間だけ押せて、すべらない", () => {
  const target = still(0, 2.85);
  const game = { player: { ...parked }, others: [target] };
  run(game, { forward: true }, 0.25);
  const pushed = target.z;
  assert.ok(pushed > 2.85 && game.player.speed > 0 && game.player.speed < 1.5, `${pushed} ${game.player.speed}`);
  run(game, { back: true }, 1);
  assert.ok(target.z - pushed < 0.1, `${target.z - pushed}`);
});

test("後ろに壁があって相手が動けないときは、自分の車も止まる", () => {
  const wall = { minX: -5, maxX: 5, minZ: 7.45, maxZ: 9 };
  const target = still(0, 6);
  const game = run({ player: { ...parked, speed: 8 }, others: [target], walls: [wall] }, { forward: true }, 3);
  assert.ok(Math.abs(game.player.speed) < 0.2, `${game.player.speed}`);
  assert.ok(carCircles(target).every((c) => c.z + CAR_RADIUS <= wall.minZ + 0.02));
  assert.ok(between(target, game.player) > 2.5, `${between(target, game.player)}`);
});

for (const [name, wall, bounds] of [
  ["家", { minX: -2, maxX: 2, minZ: -2, maxZ: 2 }, OPEN],
  ["木", { x: 0, z: 0, r: 0.32 }, OPEN],
  ["岩", { x: 0, z: 0, r: 0.6 }, OPEN],
  ["エリアの端", null, 6],
]) {
  test(`どの向きから押しても、相手は${name}を通り抜けない`, () => {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const way = { x: Math.sin(angle), z: Math.cos(angle) };
      // 壁のある向きへ押す。端は外向き、ほかは原点の壁へ内向き
      const out = wall ? 1 : -1;
      const reach = wall ? 4.2 : 2;
      const target = still(-way.x * reach * out, -way.z * reach * out, angle + 0.7);
      const player = { ...parked, heading: angle, speed: TURBO_SPEED,
        x: target.x - way.x * 4, z: target.z - way.z * 4 };
      const game = { player, others: [target], walls: wall ? [wall] : [], bounds };
      run(game, { forward: true }, 3, () => {
        for (const c of carCircles(target)) {
          const free = resolvePosition(c, game.walls, bounds, CAR_RADIUS);
          assert.ok(between(free, c) < 0.1, `${i} (${c.x}, ${c.z})`);
        }
        if (wall) assert.ok(target.x * way.x + target.z * way.z < 0.5, `${i} 向こう側へ抜けた`);
      });
    }
  });
}

test("押した先の別の車も、弱く押される", () => {
  const [first, second] = [still(0, 6), still(0, 9)];
  run(crash(8, first, { others: [first, second] }), { brake: true }, 3);
  assert.ok(second.z > 9.1, `${second.z}`);
  assert.ok(second.z - 9 < first.z - 6, `${second.z - 9} ${first.z - 6}`);
  assert.ok(between(first, second) > 2.5, `${between(first, second)}`);
});

test("停めてある車も同じように押せて、元の場所へは戻らない", () => {
  const car = { state: { ...parked, z: 6 } };
  run(crash(8, car), { brake: true }, 12);
  assert.ok(car.state.z > 7.5, `${car.state.z}`);
});

/** 1台の町の車を、横から秒速 speed で突き飛ばす。 */
function knock(car, speed = 8, side = 1) {
  const way = { x: Math.cos(car.heading) * side, z: -Math.sin(car.heading) * side };
  const [circle] = circlesOf(car);
  shove({ target: circle, direction: way, speed, depth: 0.05, point: circle }, speed, [], OPEN);
}

function drive(traffic, seconds, { player = { x: 500, z: 500 }, walls = [], obstacles = [], dt = DT, each } = {}) {
  for (let t = 0; t < seconds; t += dt) {
    slide(traffic.cars, dt, walls, world.bounds);
    traffic.update(dt, obstacles, player, walls, world.bounds);
    each?.(t);
  }
}

test("押しのけた町の車は、10秒以内に元の線へ戻って走り出す", () => {
  for (const area of world.areas) {
    const traffic = new Traffic(area, 1);
    const [car] = traffic.cars;
    const [lane] = car.route;
    knock(car);
    let back = null;
    drive(traffic, 10, {
      walls: area.obstacles,
      each: (t) => {
        if (back === null && !car.push && car.speed > 1) back = { t, route: car.route[0] };
      },
    });
    assert.ok(back, area.name);
    assert.equal(back.route, lane, area.name);
  }
});

test("押されている間と、止まって1.5秒たつまでは、自分では走らない", () => {
  const traffic = new Traffic(world.areas[0], 1);
  const [car] = traffic.cars;
  knock(car);
  drive(traffic, 0.9);
  const rest = { x: car.x, z: car.z };
  drive(traffic, 1.2);
  assert.deepEqual({ x: car.x, z: car.z }, rest);
});

test("戻る先がふさがっている間は待ち、長く戻れないと、見えないときに別の道へ移る", () => {
  const traffic = new Traffic(world.areas[0], 1);
  const [car] = traffic.cars;
  knock(car);
  drive(traffic, 1);
  const rest = { x: car.x, z: car.z };
  // 車のまわりを人で囲む
  const obstacles = Array.from({ length: 12 }, (_, i) => ({
    x: rest.x + Math.sin(i) * 2, z: rest.z + Math.cos(i) * 2, r: 0.4,
  }));
  drive(traffic, 6, { obstacles, player: rest });
  assert.deepEqual({ x: car.x, z: car.z }, rest);
  drive(traffic, 15, { obstacles, player: rest });
  assert.deepEqual({ x: car.x, z: car.z }, rest, "見えている間は移さない");
  drive(traffic, 1, { obstacles });
  assert.ok(!car.push && between(car, rest) > 4, `${between(car, rest)}`);
});

test("交差点で押しのけても、ほかの車は10分の間に動けなくならない", () => {
  const dt = 1 / 20;
  for (const seed of [1, 2, 3, 4, 5]) {
    for (const area of world.areas) {
      const traffic = new Traffic(area, area.traffic, seed);
      const idle = new Map(traffic.cars.map((car) => [car, 0]));
      let next = 3;
      let knocked = 0;
      // 人が町の中にいて、近くの車は移されない
      drive(traffic, 600, {
        dt, walls: area.obstacles, player: area.center,
        each: (t) => {
          const turning = traffic.cars.find((car) => !car.push && car.route[0].kind === "turn");
          if (t > next && turning) {
            knock(turning, 4 + (knocked % 3) * 2, knocked % 2 ? 1 : -1);
            knocked++;
            next = t + 7;
          }
          for (const car of traffic.cars) {
            idle.set(car, car.speed > 0.2 || car.push ? 0 : idle.get(car) + dt);
            assert.ok(idle.get(car) < 40, `${area.name} seed ${seed} ${t}`);
          }
        },
      });
      assert.ok(knocked > 20, `${area.name} ${knocked}`);
      assert.ok(traffic.cars.filter((car) => car.speed > TRAFFIC_SPEED / 2).length > 0, `${area.name} seed ${seed}`);
    }
  }
});

test("押されて滑る車の先にいる住人は、跳んでよけて、車にめり込まない", () => {
  const circuit = { points: [{ x: 0, z: 0 }, { x: 0, z: 0.001 }], lengths: [0, 0.001], length: 0.001 };
  const villagers = new Villagers([circuit], 1);
  const [villager] = villagers.list;
  // 車体の横へ滑るので、向きでなく滑る向きで見ないとよけられない
  const target = still(-3, 0);
  const [circle] = circlesOf(target);
  shove({ target: circle, direction: { x: 1, z: 0 }, speed: 8, depth: 0, point: target }, 8, [], OPEN);
  let under = 0;
  for (let t = 0; t < 2; t += DT) {
    slide([target], DT, [], OPEN);
    villagers.update(DT, [], [target], null);
    if (carCircles(target).some((c) => between(c, villager) < c.r)) {
      under++;
      assert.ok(villager.height > 0.9, `${t} ${villager.height}`);
    }
  }
  assert.ok(under > 0);
});

test("仲間のよけ方は、押されて滑る車の、滑る先を見る", () => {
  const car = { ...still(0, 0), push: { vx: 6, vz: 0, spin: 0 } };
  assert.equal(isInPath({ x: 2.5, z: 0.55 }, car), true);
  assert.equal(isInPath({ x: 0, z: 3.5 }, car), false);
});
