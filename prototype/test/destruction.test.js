import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { Destruction, FRAGILITY, PLANT_FRAGILITY, RESTORE_DISTANCE, RESTORE_SECONDS } from "../src/destruction.js";
import { HALF_SIZE } from "../src/layout.js";
import { resolvePosition } from "../src/movement.js";
import { isOpenPath } from "../src/scenery.js";
import { Traffic } from "../src/traffic.js";
import { CAR_RADIUS, carCircles, collideCar, driveCar, MAX_SPEED, ownedCircles, TURBO_SPEED } from "../src/vehicle.js";
import { createWorld } from "../src/world.js";

const DT = 1 / 60;
const FAR = { x: 500, z: 500 };
const world = createWorld(Object.values(AREAS));
const all = world.areas.flatMap((area) => area.obstacles);
const parked = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
const plant = (kind, extra) => ({ id: "t:p0", kind, x: 0, z: 5, r: 0.5, ...extra });

/** すべての植物に見た目がある状態。知らせは events に残る。 */
function everything() {
  const destruction = new Destruction();
  const events = [];
  destruction.register(Object.keys(PLANT_FRAGILITY), {
    broke: (e) => events.push(["broke", e]), restored: (e) => events.push(["restored", e]),
  });
  return { destruction, events };
}

/** アクセルは踏まず、ぶつかる速さを保ったまま当てる。 */
function ram(destruction, obstacles, { speed, heading = 0, x = 0, z = 0, seconds = 3, input = {} }) {
  let car = { ...parked, x, z, heading, speed };
  const hits = [];
  for (let t = 0; t < seconds; t += DT) {
    // 自然な減速で、ねらった速さを下回らないようにする
    const coasting = hits.length || input.forward ? car : { ...car, speed };
    const solid = destruction.standing(obstacles);
    car = collideCar(driveCar(coasting, input, DT, TURBO_SPEED), solid, 1000, destruction.fragilityOf);
    destruction.apply(car.hits, solid);
    hits.push(...car.hits);
  }
  return { car, hits };
}

for (const [kind, name] of [["hibiscus", "small"], ["bush", "bush"], ["tree", "tree"]]) {
  const { speed, drag } = FRAGILITY[name];

  test(`${kind}は、秒速${speed}m以上で向かうと壊れ、車は速さの${drag * 100}%を失う`, () => {
    const { destruction, events } = everything();
    const car = { ...parked, z: 3.1, speed: speed + 0.01 };
    const after = collideCar(car, [plant(kind)], 1000, destruction.fragilityOf);
    assert.equal(after.hits[0].broke, true);
    assert.equal(after.z, car.z);
    assert.ok(Math.abs(after.speed - car.speed * (1 - drag)) < 1e-9, `${after.speed}`);
    destruction.apply(after.hits, [plant(kind)]);
    assert.deepEqual(events.map(([type, e]) => [type, e.id, e.kind]), [["broke", "t:p0", kind]]);
  });

  test(`${kind}は、それより遅いと壊れず、車はいまと同じように止まる`, () => {
    const { destruction, events } = everything();
    const slow = { speed: speed - 0.01 };
    const { car, hits } = ram(destruction, [plant(kind)], slow);
    assert.equal(hits[0].broke, false);
    assert.equal(car.speed, 0);
    assert.ok(carCircles(car).every((c) => Math.hypot(c.x, c.z - 5) >= CAR_RADIUS + 0.5 - 1e-6));
    assert.equal(events.length, 0);
  });
}

test("見た目を受け持つ側がない種類は、最高速でぶつかっても壊れず止まる", () => {
  const destruction = new Destruction();
  destruction.register(["bush"]);
  const { car, hits } = ram(destruction, [plant("tree")], { speed: TURBO_SPEED });
  assert.equal(hits[0].broke, false);
  assert.equal(car.speed, 0);
});

test("種類のない物と知らない種類は、壊れない", () => {
  const { destruction } = everything();
  destruction.register(["rock", "stump", "hedge", "statue"]);
  for (const kind of [undefined, "rock", "stump", "hedge", "statue"]) assert.equal(destruction.fragilityOf({ kind }), null, `${kind}`);
});

test("植物でない物は、障害物に書いた壊れやすさで壊れる", () => {
  const destruction = new Destruction();
  destruction.register(["desk"]);
  assert.equal(destruction.fragilityOf({ kind: "desk", fragility: "bush" }), FRAGILITY.bush);
});

test("いくつかの円でできた物は、1回でまとめて壊れる", () => {
  const { destruction, events } = everything();
  const parts = [-0.6, 0.6].map((x) => plant("bush", { x }));
  const { hits } = ram(destruction, parts, { speed: 4 });
  assert.equal(hits.length, 1);
  assert.equal(events.length, 1);
  assert.deepEqual(destruction.standing(parts), []);
});

test("当たった相手と、相手への向きと、向かう速さが返る", () => {
  const wall = { minX: -5, maxX: 5, minZ: 5, maxZ: 6 };
  const [hit] = ram(new Destruction(), [wall], { speed: 6 }).hits;
  assert.equal(hit.target, wall);
  assert.deepEqual(hit.direction, { x: 0, z: 1 });
  assert.ok(Math.abs(hit.speed - 6) < 0.1, `${hit.speed}`);
});

test("後ろ向きにぶつかると、相手への向きは車の後ろになる", () => {
  const wall = { minX: -5, maxX: 5, minZ: -5, maxZ: -4 };
  const [hit] = ram(new Destruction(), [wall], { speed: -2 }).hits;
  assert.ok(Math.abs(hit.direction.x) < 1e-9 && hit.direction.z === -1, JSON.stringify(hit.direction));
  assert.ok(hit.speed > 1.5, `${hit.speed}`);
});

test("浅い角度でこすると、正面からより遅い衝突になり、木は壊れない", () => {
  const wall = { minX: 1, maxX: 3, minZ: -5, maxZ: 60, kind: "tree" };
  const { destruction } = everything();
  const { hits } = ram(destruction, [wall], { speed: MAX_SPEED, heading: 0.2 });
  assert.ok(hits[0].speed > 0 && hits[0].speed < MAX_SPEED / 2, `${hits[0].speed}`);
  assert.equal(hits[0].broke, false);
});

test("壁を押し続けても、こすり続けても、衝突は1回だけ数える", () => {
  const front = { minX: -5, maxX: 5, minZ: 5, maxZ: 6 };
  const side = { minX: 1, maxX: 3, minZ: -5, maxZ: 200 };
  for (const [wall, heading] of [[front, 0], [side, 0.2]]) {
    const { hits } = ram(new Destruction(), [wall], { speed: 6, heading, seconds: 5, input: { forward: true } });
    assert.equal(hits.length, 1, `${hits.length}`);
  }
});

test("いったん離れてからもう一度当たると、別の衝突として数える", () => {
  const wall = { minX: -5, maxX: 5, minZ: 5, maxZ: 6 };
  let car = ram(new Destruction(), [wall], { speed: 4 }).car;
  const hits = [];
  for (const [input, seconds] of [[{ back: true }, 1], [{ forward: true }, 3]]) {
    for (let t = 0; t < seconds; t += DT) {
      car = collideCar(driveCar(car, input, DT), [wall], 1000);
      hits.push(...car.hits);
    }
  }
  assert.equal(hits.length, 1);
});

test("町の車に当たると、どの車かが分かり、前後の円があっても1回に数える", () => {
  const area = world.areas[0];
  const traffic = new Traffic(area, 1);
  const [other] = traffic.cars;
  const back = 6;
  const start = { x: other.x - Math.sin(other.heading) * back, z: other.z - Math.cos(other.heading) * back };
  const { hits } = ram(new Destruction(), traffic.circles, { speed: 5, heading: other.heading, ...start });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].target.kind, "trafficCar");
  assert.equal(hits[0].target.owner, other);
});

test("車の円は、持ち主を含めずに値として書き出せる", () => {
  const owner = {};
  owner.self = owner;
  const [circle] = ownedCircles([{ x: 0, z: 0, r: 1 }], "car", owner);
  assert.equal(circle.owner, owner);
  assert.deepEqual(JSON.parse(JSON.stringify(circle)), { x: 0, z: 0, r: 1, kind: "car" });
});

test("エリアの植物の当たり判定は、種類と、見た目の植物と同じ id を持つ", () => {
  for (const { id, local, plants, obstacles } of world.areas) {
    const byId = new Map(obstacles.map((o) => [o.id, o]));
    assert.equal(byId.size, obstacles.length, `${id} の id が重なる`);
    for (const p of plants) assert.equal(byId.get(p.id).kind, p.fence ? "hedge" : p.kind);
    assert.deepEqual(local.plants.map((p) => p.id), plants.map((p) => p.id));
  }
});

/** まわりに何もない所から、まっすぐ最高速でぶつける。 */
function headOn(destruction, o) {
  const [x, z] = "r" in o ? [o.x, o.z - o.r - 3] : [(o.minX + o.maxX) / 2, o.minZ - 3];
  return ram(destruction, [o], { speed: TURBO_SPEED, x, z, seconds: 1 });
}

test("家、名所、岩、切り株、囲いの茂みは、ターボの最高速でぶつかっても壊れず、通り抜けられない", () => {
  const { destruction, events } = everything();
  const solid = all.filter((o) => !destruction.fragilityOf(o));
  assert.ok(solid.some((o) => o.kind === "hedge") && solid.some((o) => o.kind === "rock") && solid.some((o) => !o.kind));
  for (const o of solid) {
    const { car, hits } = headOn(destruction, o);
    assert.equal(hits[0].broke, false, JSON.stringify(o));
    assert.ok(Math.abs(car.speed) < 0.5 * TURBO_SPEED, JSON.stringify(o));
    assert.deepEqual(resolvePosition(carCircles(car)[0], [o], 1000, CAR_RADIUS - 1e-3),
      { x: carCircles(car)[0].x, z: carCircles(car)[0].z }, JSON.stringify(o));
  }
  assert.equal(events.length, 0);
});

test("壊せる物をいくら壊しても、ターボの車はエリアの外へ出られない", () => {
  const { destruction } = everything();
  for (const { center, name, obstacles, passages } of world.areas) {
    for (let i = 0; i < 90; i++) {
      const heading = (i / 90) * Math.PI * 2;
      let car = { ...parked, x: center.x, z: center.z, heading };
      for (let t = 0; t < 6; t += DT) {
        const solid = destruction.standing(obstacles);
        car = collideCar(driveCar(car, { forward: true }, DT, TURBO_SPEED), solid, world.bounds, destruction.fragilityOf);
        destruction.apply(car.hits, solid);
        const [dx, dz] = [Math.abs(car.x - center.x), Math.abs(car.z - center.z)];
        const inside = (dx ** 4 + dz ** 4) ** 0.25 < HALF_SIZE - 1.5
          // 通路の先は隣のエリアで、そこも茂みに囲まれている
          || passages.some((line) => line.some((p) => Math.hypot(p.x - car.x, p.z - car.z) < 6))
          || world.areas.some((a) => a.center !== center && world.areaAt(car) === a);
        assert.ok(inside, `${name} ${i} (${car.x}, ${car.z})`);
      }
    }
  }
});

test("壊れた物のあった場所は、車もキャラも仲間の道選びも通れる", () => {
  const { destruction } = everything();
  const [area] = world.areas;
  const tree = area.obstacles.find((o) => o.kind === "tree");
  const before = resolvePosition(tree, destruction.standing([tree]), 1000);
  assert.notDeepEqual(before, { x: tree.x, z: tree.z });

  headOn(destruction, tree);
  const solid = destruction.standing([tree]);
  assert.deepEqual(resolvePosition(tree, solid, 1000), { x: tree.x, z: tree.z });
  const car = ram(destruction, [tree], { speed: 1, x: tree.x, z: tree.z - 3, seconds: 2, input: { forward: true } }).car;
  assert.ok(car.z > tree.z + 2, `${car.z}`);
});

test("壊れた物を抜ける道は、仲間の散歩の道に選べる", () => {
  const { destruction } = everything();
  const bush = { id: "t:p0", kind: "bush", x: 10, z: 10, r: 1 };
  const open = { distanceToRoad: () => 100 };
  const canWalk = () => isOpenPath(open, { x: 7, z: 10 }, { x: 13, z: 10 }, destruction.standing([bush]));
  assert.equal(canWalk(), false);
  destruction.apply([{ target: bush, broke: true }], [bush]);
  assert.equal(canWalk(), true);
});

/** 1本の茂みを壊した状態。seconds 秒進めたあとも壊れているかを返す。 */
function smashed() {
  const { destruction, events } = everything();
  const bush = plant("bush");
  headOn(destruction, bush);
  const wait = (seconds, player = FAR, occupants = []) => {
    destruction.update(seconds, player, occupants);
    return destruction.isBroken(bush.id);
  };
  return { destruction, events, bush, wait };
}

test("壊れた物は60秒たつと戻り、戻ったことが知らされる", () => {
  const { events, bush, wait, destruction } = smashed();
  assert.equal(wait(RESTORE_SECONDS - 0.1), true);
  assert.equal(wait(0.2), false);
  assert.deepEqual(events.map(([type]) => type), ["broke", "restored"]);
  assert.equal(events[1][1].target, bush);
  assert.deepEqual(destruction.standing([bush]), [bush]);
});

test("60秒たっても、プレイヤーが近いうちは戻らず、離れると戻る", () => {
  const { bush, wait } = smashed();
  assert.equal(wait(RESTORE_SECONDS, { x: bush.x + RESTORE_DISTANCE - 1, z: bush.z }), true);
  assert.equal(wait(DT, { x: bush.x + RESTORE_DISTANCE + 1, z: bush.z }), false);
});

test("60秒たっても、その場所に車や人や仲間がいるうちは戻らない", () => {
  const { bush, wait } = smashed();
  assert.equal(wait(RESTORE_SECONDS, FAR, [{ x: bush.x + 1, z: bush.z, r: CAR_RADIUS }]), true);
  assert.equal(wait(DT, FAR, [{ x: bush.x + 3, z: bush.z, r: CAR_RADIUS }]), false);
});
