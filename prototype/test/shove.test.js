import assert from "node:assert/strict";
import * as THREE from "three";
import { Character, DODGE_JUMP } from "../src/character.js";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { baseMeadow } from "../src/areas/meadow/area.ts";
import { CAR_TYPES } from "../src/car-types.ts";
import { resolvePosition } from "../src/movement.ts";
import { shove, slide } from "../src/shove.ts";
import { Traffic } from "../src/traffic.ts";
import { CAR_RADIUS, carCircles, collideCar, driveCar, ownedCircles, TURBO_SPEED } from "../src/vehicle.ts";
import { isInPath, passable, threatsTo, Villagers } from "../src/villagers.ts";
import { createWorld } from "../src/world.ts";

const DT = 1 / 60;
const OPEN = 1000;
const world = createWorld(Object.values(AREAS));
const parked = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
const still = (x, z, heading = 0) => ({ x, z, heading, speed: 0 });
const circlesOf = (owner) => ownedCircles(carCircles(owner.state ?? owner), "trafficCar", owner);
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** プレイヤーの車と、押される車たちを1コマ進める。 */
function tick(game, input) {
  const { walls = [], bounds = OPEN, others, roadGap, weight } = game;
  const solid = [...walls, ...others.flatMap(circlesOf)];
  game.player = collideCar(driveCar(game.player, input, DT, game.top), solid, bounds, undefined, (contact, mover) => contact.target.owner
    && shove(contact, mover, { walls, bounds, roadGap, weight, others: others.filter((o) => o !== contact.target.owner).flatMap(circlesOf) }));
  slide(others, DT, [...walls, ...carCircles(game.player)], bounds);
}

function run(game, input, seconds, each) {
  for (let t = 0; t < seconds; t += DT) {
    tick(game, input);
    each?.();
  }
  return game;
}

/** 町の車1台を押す。ぶつけた側は車ではないので、すぐ通り抜けを始めない。 */
function push(target, way, speed, others = []) {
  const [circle] = circlesOf(target);
  shove({ target: circle, direction: way, speed, depth: 0.05, point: circle }, { ...parked, speed },
    { walls: [], bounds: OPEN, others, chase: false });
}

const overlap = (a, b) => Math.max(0, ...carCircles(a).flatMap((p) => carCircles(b).map((q) => p.r + q.r - between(p, q))));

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

// 距離はチケットの目安。±30%に入ればよい。向きは当たった向き
for (const [speed, distance] of [[8, 2.5], [4, 1]]) {
  for (const [name, input] of [["アクセルを踏み続けて", { forward: true }], ["アクセルを離して", {}], ["ブレーキをかけて", { brake: true }]]) {
    test(`秒速${speed}mで正面から当たって${name}も、相手がすべるのは約${distance}m`, () => {
      const target = still(0, 6);
      const game = crash(speed, target);
      run(game, input, 3, () => assert.ok(overlap(game.player, target) < 0.05, `${overlap(game.player, target)}`));
      const slid = target.z - 6;
      assert.ok(slid >= distance * 0.7 && slid <= distance * 1.3, `${slid}`);
    });
  }

  test(`秒速${speed}mで当たってアクセルを踏み続けると、相手は横へよけ、自分は追い越していく`, () => {
    const target = still(0, 6);
    const game = run(crash(speed, target), { forward: true }, 3);
    assert.ok(Math.abs(target.x) > 1.6, `${target.x}`);
    assert.ok(game.player.z > target.z + 2, `${game.player.z} ${target.z}`);
  });
}

test("相手の中心がずれている側へ、相手はよける", () => {
  for (const offset of [0.5, -0.5]) {
    const target = still(offset, 6);
    run(crash(8, target), { forward: true }, 2);
    assert.equal(Math.sign(target.x), Math.sign(offset), `${target.x}`);
  }
});

test("ちょうど正面なら、相手は道の外に近い側へよける", () => {
  for (const side of [1, -1]) {
    const target = still(0, 6);
    run(crash(8, target, { roadGap: (p) => p.x * side }), { forward: true }, 2);
    assert.equal(Math.sign(target.x), side, `${target.x}`);
  }
});

test("横にも逃げ場がないときは、相手は壁になり、自分の車も止まる", () => {
  const walls = [1, -1].map((side) => ({ minX: side > 0 ? 0.9 : -3, maxX: side > 0 ? 3 : -0.9, minZ: -5, maxZ: 40 }));
  const target = still(0, 6);
  const game = crash(8, target, { walls });
  run(game, { forward: true }, 3, () => assert.ok(overlap(game.player, target) < 0.05, `${overlap(game.player, target)}`));
  // 止まったあとは、触れたままアクセルを踏むと秒速1.5m未満でじわじわ押せるだけ
  assert.ok(game.player.speed < 1.5 && game.player.z < target.z - 2.5, `${game.player.speed} ${game.player.z} ${target.z}`);
  const stopped = crash(8, still(0, 6), { walls });
  let slowest = Infinity;
  run(stopped, { forward: true }, 1.5, () => (slowest = Math.min(slowest, stopped.player.speed)));
  assert.ok(slowest < 0.2, `${slowest}`);
});

test("当たった衝突には、相手との相対の速さが入る", () => {
  const [hit] = crash(8).player.hits;
  assert.ok(Math.abs(hit.impact - 8) < 0.1, `${hit.impact}`);

  const sliding = { ...still(0, 2.82), push: { vx: 0, vz: 6, spin: 0 } };
  const game = { player: { ...parked, speed: 6 }, others: [sliding] };
  tick(game, { forward: true });
  const [again] = game.player.hits;
  assert.ok(again.speed > 5 && again.impact < 0.5, `${again.speed} ${again.impact}`);
});

test("向かってくる車との衝突は、相対の速さが自分の速さより大きい", () => {
  const coming = { ...still(0, 2.85, Math.PI), speed: 3 };
  const game = { player: { ...parked, speed: 5 }, others: [coming] };
  tick(game, { forward: true });
  assert.ok(Math.abs(game.player.hits[0].impact - 8) < 0.2, `${game.player.hits[0].impact}`);
});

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

const byWeight = Object.entries(CAR_TYPES).sort(([, a], [, b]) => a.weight - b.weight);

for (const speed of [4, 8, 16]) {
  test(`秒速${speed}mで当たると、重い車ほど相手を遠くまで滑らせ、自分の速さは残る`, () => {
    const results = byWeight.map(([, { weight }]) => {
      const target = still(0, 6);
      const game = crash(speed, target, { weight });
      const kept = game.player.speed / speed;
      run(game, { brake: true }, 4);
      return { slid: target.z - 6, kept };
    });
    results.slice(1).forEach(({ slid, kept }, i) => {
      assert.ok(slid > results[i].slid && kept > results[i].kept, `${byWeight[i + 1][0]} ${slid} ${kept}`);
    });
  });
}

test("押した先の別の車も、弱く押される", () => {
  const [first, second] = [still(0, 6), still(0, 9)];
  run(crash(8, first, { others: [first, second] }), { brake: true }, 3);
  assert.ok(second.z > 9.1, `${second.z}`);
  assert.ok(second.z - 9 < first.z - 6, `${second.z - 9} ${first.z - 6}`);
  assert.ok(between(first, second) > 2.5, `${between(first, second)}`);
});

test("停めてある車も同じように押せて、元の場所へは戻らず、止まれば押された印が消える", () => {
  const car = { state: { ...parked, z: 6 } };
  run(crash(8, car), { brake: true }, 12);
  assert.ok(car.state.z > 7.5, `${car.state.z}`);
  assert.equal(car.state.push, undefined);
});

test("3台が並んでいても、どの車もほかの車にめり込まない", () => {
  for (const speed of [2, 3, 5, 8, 11]) {
    const cars = [still(0, 6), still(0, 8.81), still(0, 11.62)];
    push(cars[0], { x: 0, z: 1 }, speed, cars.slice(1).flatMap(circlesOf));
    for (let t = 0; t < 3; t += DT) {
      slide(cars, DT, [], OPEN);
      for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) assert.ok(overlap(cars[a], cars[b]) < 0.02, `${speed} ${t} ${a}-${b}`);
    }
  }
});

/** 1台の町の車を、横から秒速 speed で突き飛ばす。 */
function knock(car, speed = 8, side = 1) {
  const way = { x: Math.cos(car.heading) * side, z: -Math.sin(car.heading) * side };
  push(car, way, speed);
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
  while (car.push.vx || car.push.vz) drive(traffic, DT);
  const rest = { x: car.x, z: car.z };
  drive(traffic, 1.4);
  assert.deepEqual({ x: car.x, z: car.z }, rest);
  drive(traffic, 0.3);
  assert.notDeepEqual({ x: car.x, z: car.z }, rest);
});

test("戻る先がふさがっている間は、0.5秒ほど置いて探し直し、順番待ちの列からは一度だけ外れる", () => {
  const traffic = new Traffic(world.areas[0], 1);
  const [car] = traffic.cars;
  const count = { goalFor: 0, release: 0 };
  for (const name of Object.keys(count)) {
    const original = traffic[name].bind(traffic);
    traffic[name] = (...args) => (count[name]++, original(...args));
  }
  knock(car);
  const people = Array.from({ length: 24 }, (_, i) => ({ x: car.x + Math.sin(i) * 4, z: car.z + Math.cos(i) * 4, r: 1.8 }));
  drive(traffic, 8, { obstacles: people, player: car });
  assert.ok(count.goalFor <= 14, `${count.goalFor}`);
  assert.equal(count.release, 1);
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
  for (const seed of [1, 7, 42]) {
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
            // ここで確かめるのは押しのけた後の流れなので、傷みは残さない（壊れた車は traffic-damage.test.js）
            turning.damage.repair();
            knocked++;
            next = t + 7;
          }
          for (const car of traffic.cars) {
            // 押された車自身は、戻る先がふさがっていれば待ってよい
            idle.set(car, car.speed > 0.2 || car.push ? 0 : idle.get(car) + dt);
            assert.ok(idle.get(car) < 40, `${area.name} seed ${seed} ${t}`);
          }
        },
      });
      assert.ok(knocked > 20, `${area.name} ${knocked}`);
    }
  }
});

test("押されて滑る車の先にいる住人は、跳んでよけて、車にめり込まない", () => {
  const circuit = { points: [{ x: 0, z: 0 }, { x: 0, z: 0.001 }], lengths: [0, 0.001], length: 0.001 };
  const villagers = new Villagers([circuit], 1);
  const [villager] = villagers.list;
  // 車体の横へ滑るので、向きでなく滑る向きで見ないとよけられない
  const target = still(-3, 0);
  push(target, { x: 1, z: 0 }, 8);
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

test("向き、速さ、ほかの車のあるなしを変えても、押しのけた町の車はどれも10秒以内に戻る", () => {
  for (const area of world.areas) {
    for (const count of [1, area.traffic]) {
      for (const speed of [3, 6, 11]) {
        for (let k = 0; k < 8; k++) {
          const traffic = new Traffic(area, count);
          const [car] = traffic.cars;
          push(car, { x: Math.sin((k * Math.PI) / 4), z: Math.cos((k * Math.PI) / 4) }, speed);
          drive(traffic, 10, { walls: area.obstacles, player: car });
          assert.ok(!car.push, `${area.id} ${count} ${speed} ${k}`);
        }
      }
    }
  }
});

test("森の木の奥へ押し込まれ、直接は戻れない車も、戻れる所まで下がって10秒以内に戻る", () => {
  const forest = world.areas.find((area) => area.id === "forest");
  const traffic = new Traffic(forest, 1, 19);
  drive(traffic, 18 * 0.37, { player: { x: 999, z: 999 }, dt: 1 / 30 });
  const [car] = traffic.cars;
  push(car, { x: Math.sin(18 * 0.7), z: Math.cos(18 * 0.7) }, 8);
  drive(traffic, 10, { walls: forest.obstacles, player: car });
  assert.ok(!car.push, `${car.x} ${car.z}`);
});

test("よける仲間は実際に跳び、滑ってくる車にも、止まった車にもめり込まない", () => {
  const gltf = () => {
    const scene = new THREE.Group();
    for (const name of ["Tail", "Head"]) scene.add(Object.assign(new THREE.Group(), { name }));
    return { scene, animations: ["Idle", "Walk", "Run"].map((name) => new THREE.AnimationClip(name, 1, [])) };
  };
  for (const [speed, z] of [[4, 2.6], [8, 3.8], [11, 4.2]]) {
    const car = { ...still(0, 0), push: { vx: 0, vz: 0, spin: 0 } };
    push(car, { x: 0, z: 1 }, speed);
    const companion = new Character("なかま", gltf(), 0, z);
    let highest = 0;
    for (let t = 0; t < 2; t += DT) {
      slide([car], DT, [], OPEN);
      const threats = threatsTo(companion.position, [car]);
      if (threats.length) companion.jump(DODGE_JUMP);
      companion.update(DT, { x: 0, z: 0 }, 0, passable(circlesOf(car), threats), OPEN);
      highest = Math.max(highest, companion.position.y);
      const inside = carCircles(car).some((c) => between(c, companion.position) < c.r);
      // 車の屋根の高さ
      assert.ok(!inside || companion.position.y > 0.9, `${speed} ${t} ${companion.position.y}`);
    }
    assert.ok(highest > 0.9, `${speed} ${highest}`);
  }
});

test("戻れない車と後ろの車がプレイヤーのそばで向き合っても、後ろの車が場所を空けて、どちらも走り出す", () => {
  // 道を番号で選ぶので、草原に道を足しても同じ例になるよう、真ん中の道だけで試す
  const [meadow] = createWorld([baseMeadow]).areas;
  // 行き先が後ろの車に重なる例と、行き先への通り道を後ろの車がふさぐ例
  for (const [index, turn] of [[12, 1], [2, 4], [5, 4]]) {
    const traffic = new Traffic(meadow, 2);
    const [first, second] = traffic.cars;
    const lane = traffic.lanes[index];
    for (const car of traffic.cars) traffic.putOn(car, lane);
    first.travelled = lane.length * 0.6;
    second.travelled = first.travelled - 3;
    for (const car of traffic.cars) traffic.place(car);
    const angle = first.heading + (turn * Math.PI) / 6;
    push(first, { x: Math.sin(angle), z: Math.cos(angle) }, 9);

    const player = { x: first.x, z: first.z };
    let ran = false;
    drive(traffic, 10, { walls: meadow.obstacles, player, dt: 1 / 30 });
    assert.ok(!first.push, `${index}: ${first.x} ${first.z} ${second.x} ${second.z}`);
    drive(traffic, 4, { walls: meadow.obstacles, player, dt: 1 / 30, each: () => (ran ||= second.speed > 1) });
    assert.ok(ran, `${index}: ${second.speed}`);
  }
});

test("後ろから来た車は、押された車が戻ろうとしている場所の手前で止まる", () => {
  const traffic = new Traffic(world.areas[0], 2);
  const [first, second] = traffic.cars;
  const [lane] = traffic.lanes;
  for (const car of traffic.cars) traffic.putOn(car, lane);
  first.travelled = lane.length * 0.5;
  second.travelled = 0;
  for (const car of traffic.cars) traffic.place(car);
  knock(first, 8);
  const goal = traffic.rejoinPoint(first, lane);
  drive(traffic, 4, { each: () => first.push && assert.ok(overlap(second, goal) < 0.05, `${overlap(second, goal)}`) });
  assert.ok(!first.push);
});

test("線へ戻る車の行く先にいる住人は、当たる前によける", () => {
  const traffic = new Traffic(world.areas[0], 1);
  const [car] = traffic.cars;
  knock(car);
  while (car.push && !car.speed) drive(traffic, DT);
  const from = { x: car.x, z: car.z };
  drive(traffic, DT);
  const step = between(from, car);
  const way = { x: (car.x - from.x) / step, z: (car.z - from.z) / step };
  const ahead = { x: car.x + way.x * 1.65, z: car.z + way.z * 1.65 };
  assert.ok(car.push && carCircles(car).every((c) => between(c, ahead) > c.r + 0.4), "まだ当たっていない");
  assert.equal(isInPath(ahead, car), true);
});

/** 戻れない車と後ろの車が向き合う配置。count 台を3mおきに並べ、先頭を突き飛ばす。 */
function jam(count, index = 2, turn = 4) {
  const meadow = world.areas.find((area) => area.id === "meadow");
  const traffic = new Traffic(meadow, count);
  const lane = traffic.lanes[index];
  traffic.cars.forEach((car, i) => {
    traffic.putOn(car, lane);
    car.travelled = lane.length * 0.6 - i * 3;
    traffic.place(car);
  });
  const [first] = traffic.cars;
  const angle = first.heading + (turn * Math.PI) / 6;
  push(first, { x: Math.sin(angle), z: Math.cos(angle) }, 9);
  return { traffic, game: { walls: meadow.obstacles, player: { x: first.x, z: first.z }, dt: 1 / 30 } };
}

test("下がる車は、後ろに停めた車や立っている人がいても、めり込まない", () => {
  for (const back of [1.85, 2, 2.2]) {
    const { traffic, game } = jam(2);
    const [, second] = traffic.cars;
    const behind = (distance) => ({ x: second.x - Math.sin(second.heading) * distance, z: second.z - Math.cos(second.heading) * distance });
    const parkedCar = carCircles({ ...behind(back + 1), heading: second.heading });
    for (const obstacles of [[{ ...behind(back), r: 0.38 }], parkedCar]) {
      const fresh = jam(2);
      const car = fresh.traffic.cars[1];
      const room = (o) => Math.min(...carCircles(car).map((c) => between(c, o) - o.r - c.r));
      const start = obstacles.map((o) => Math.min(0, room(o)));
      drive(fresh.traffic, 6, { ...fresh.game, obstacles,
        each: () => obstacles.forEach((o, i) => assert.ok(room(o) > start[i] - 0.05, `${back} ${room(o)}`)) });
    }
  }
});

test("後ろに2台詰まっていても、順に下がって、戻れない車は10秒以内に戻る", () => {
  const { traffic, game } = jam(3);
  drive(traffic, 10, game);
  assert.ok(!traffic.cars[0].push, JSON.stringify(traffic.cars.map((c) => [c.x.toFixed(1), c.z.toFixed(1)])));
});

test("道を譲る車は、下がったり進んだりを小刻みに繰り返さない", () => {
  for (const count of [2, 3]) {
    const { traffic, game } = jam(count);
    const second = traffic.cars[1];
    const moves = [];
    let before = second.travelled;
    drive(traffic, 6, { ...game, each: () => {
      const way = Math.sign(second.travelled - before);
      before = second.travelled;
      if (way && way !== moves.at(-1)) moves.push(way);
    } });
    // 追いつく、下がる、また走る
    assert.ok(moves.length <= 3, `${count}: ${moves}`);
  }
});

test("横へよける相手は、斜めや真横を向いていても、1コマで大きく跳ばない", () => {
  for (const [speed, offset, heading] of [[TURBO_SPEED, 0, 0], [TURBO_SPEED, -0.2, 1.57], [8, -0.2, 1.57], [8, 0.4, 0.8]]) {
    const target = still(offset, 7, heading);
    const game = { player: { ...parked, speed }, others: [target], top: TURBO_SPEED };
    let before = { ...target };
    run(game, { forward: true }, 2, () => {
      const slid = target.push ? Math.hypot(target.push.vx, target.push.vz) * DT : 0;
      const step = between(target, before) - slid;
      assert.ok(step <= 0.2, `${speed} ${offset} ${heading}: ${step}`);
      before = { ...target };
    });
  }
});

test("道を譲る配置の向きや台数を変えても、戻れない車は30秒以内に戻る", () => {
  // [2,4] の3台は、後ろの車が押された車の脇へ鼻先を入れてから下がる例
  for (const [count, index, turn] of [[3, 2, 4], [2, 2, 4], [2, 5, 4], [3, 2, 1], [3, 0, 3]]) {
    const { traffic, game } = jam(count, index, turn);
    drive(traffic, 30, game);
    assert.ok(!traffic.cars[0].push, `${count} ${index} ${turn}`);
  }
});

test("道を譲っている最中に押された車は、線へ戻ると譲る前の状態で走り出す", () => {
  const traffic = new Traffic(world.areas[0], 1);
  const [car] = traffic.cars;
  Object.assign(car, { yielding: true, backing: true });
  knock(car);
  let left;
  drive(traffic, 10, { walls: world.areas[0].obstacles, each: () => !car.push && (left ??= Object.keys(car)) });
  assert.ok(left && !left.includes("yielding") && !left.includes("backing"), `${left}`);
});
