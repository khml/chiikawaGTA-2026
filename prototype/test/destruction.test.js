import assert from "node:assert/strict";
import { test } from "node:test";
import { template } from "../src/areas/_template/index.js";
import { distanceToLine } from "../src/layout.js";
import * as AREAS from "../src/areas/index.js";
import { Destruction, FRAGILITY, PLANT_FRAGILITY } from "../src/destruction.ts";
import { HALF_SIZE, outward } from "../src/layout.js";
import { resolvePosition } from "../src/movement.ts";
import { isOpenPath } from "../src/scenery.js";
import { Traffic } from "../src/traffic.ts";
import { CAR_RADIUS, carCircles, collideCar, driveCar, keyOf, MAX_SPEED, ownedCircles, TURBO_SPEED } from "../src/vehicle.ts";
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

// 数値はチケットが定めた値。実装の表を読むと、表を書き換えても通ってしまう
for (const [kinds, speed, drag] of [
  [["hibiscus", "toadstool", "balloons", "tub"], 1.5, 0.05],
  [["bush"], 2.5, 0.15],
  [["tree", "palm", "wood"], 5, 0.6],
]) {
  for (const kind of kinds) {
    test(`${kind}は、秒速${speed}mちょうどで向かうと壊れ、車は速さの${Math.round(drag * 100)}%を失う`, () => {
      const { destruction, events } = everything();
      const car = { ...parked, z: 3.1, speed };
      const after = collideCar(car, [plant(kind)], 1000, destruction.fragilityOf);
      assert.equal(after.hits[0].broke, true);
      assert.equal(after.z, car.z);
      assert.ok(Math.abs(after.speed - speed * (1 - drag)) < 1e-9, `${after.speed}`);
      destruction.apply(after.hits, [plant(kind)]);
      assert.deepEqual(events.map(([type, e]) => [type, e.id, e.kind]), [["broke", "t:p0", kind]]);
    });

    test(`${kind}は、秒速${speed}mに満たないと壊れず、車はいまと同じように止まる`, () => {
      const { destruction, events } = everything();
      const after = collideCar({ ...parked, z: 3.11, speed: speed - 0.01 }, [plant(kind)], 1000, destruction.fragilityOf);
      assert.equal(after.hits[0].broke, false);
      assert.equal(after.speed, 0);
      assert.ok(carCircles(after).every((c) => Math.hypot(c.x, c.z - 5) >= CAR_RADIUS + 0.5 - 1e-6));
      assert.equal(events.length, 0);
    });
  }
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
  for (const { local, plants, obstacles } of world.areas) {
    const byId = new Map(obstacles.map((o) => [o.id, o]));
    for (const p of plants) assert.equal(byId.get(p.id).kind, p.fence ? "hedge" : p.kind);
    assert.deepEqual(local.plants.map((p) => p.id), plants.map((p) => p.id));
  }
});

const gapBetween = (a, b) => {
  if (!("r" in a)) [a, b] = [b, a];
  if (!("r" in a)) return Infinity;
  return "r" in b ? Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r : Math.hypot(
    Math.max(b.minX - a.x, 0, a.x - b.maxX), Math.max(b.minZ - a.z, 0, a.z - b.maxZ)) - a.r;
};

/** ひな型に、当たり判定の物を足したエリア。ほかの物と重ならないよう、遠くに置く。 */
const worldWith = (solids) => createWorld([Object.values(AREAS).find((a) => !a.side),
  { ...template, solids: [...template.solids, ...solids] }]).areas[1];
const FAR_Z = 200;
const row = (count, place) => Array.from({ length: count }, (_, i) => ({ ...place(i), r: 0.8 }));

test("同じ id は、同じ種類のひとまとまりだけが持ち、エリアをまたいで重ならない", () => {
  const desk = [0, 1].map((i) => ({ id: "desk", kind: "desk", fragility: "bush", x: i, z: FAR_Z, r: 0.8 }));
  const areas = [...world.areas, worldWith(desk)];
  const owner = new Map();
  for (const [index, { id: name, obstacles }] of areas.entries()) {
    for (const o of obstacles) {
      assert.ok(o.id.startsWith(`${name}:`), o.id);
      assert.ok((owner.get(o.id) ?? index) === index, `${o.id} がエリアをまたぐ`);
      owner.set(o.id, index);
      const parts = obstacles.filter((p) => p.id === o.id);
      assert.ok(parts.every((p) => p.kind === o.kind), o.id);
      assert.ok(parts.length === 1 || parts.some((p) => p !== o && gapBetween(o, p) < 2 * CAR_RADIUS), o.id);
    }
  }
});

test("solids に書いた id、種類、壊れやすさで、当たり判定と見た目が同じ物を引ける", () => {
  const desk = { id: "desk", kind: "desk", fragility: "bush", x: 0, z: FAR_Z, r: 0.8 };
  const area = worldWith([desk]);
  const inView = area.local.solids.find((o) => o.kind === "desk");
  const inWorld = area.obstacles.find((o) => o.kind === "desk");
  assert.equal(inView.id, "_template:desk");
  assert.equal(inWorld.id, inView.id);
  assert.equal(inWorld.fragility, "bush");

  const destruction = new Destruction();
  const broke = [];
  destruction.register(["desk"], { broke: (e) => broke.push(e.id) });
  const car = ram(destruction, [inWorld], { speed: 4, x: inWorld.x, z: inWorld.z - 4, seconds: 1 });
  assert.equal(car.hits.length, 1);
  assert.deepEqual(broke, [inView.id]);
});

test("重なって並ぶ壊れない物は、ひとまとまりの相手になる", () => {
  const solid = all.filter((o) => !(o.fragility ?? PLANT_FRAGILITY[o.kind]));
  for (const a of solid) {
    for (const b of solid) if (gapBetween(a, b) < 0) assert.equal(keyOf(a), keyOf(b), `${a.id} ${b.id}`);
  }
});

/** 全エリアの当たり判定がある町を走らせ、起きた衝突を返す。 */
function driveTown(start, seconds) {
  let car = { ...parked, ...start };
  const hits = [];
  for (let t = 0; t < seconds; t += DT) {
    car = collideCar(driveCar(car, { forward: true }, DT), all, world.bounds);
    hits.push(...car.hits);
  }
  return { car, hits };
}

test("草原と通路の茂みの継ぎ目へ正面からぶつかると、衝突は1回", () => {
  const [hub, ...branches] = world.areas;
  const hedges = (area) => area.obstacles.filter((o) => o.kind === "hedge");
  const seams = hedges(hub).flatMap((a) => branches.flatMap(hedges)
    .filter((b) => gapBetween(a, b) < 0).map((b) => [a, b]));
  let tried = 0;
  for (const [a, b] of seams) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    // 2つの円の表面が交わる所をねらう
    const t = (length + a.r - b.r) / 2 / length;
    const aim = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    for (const side of [1, -1]) {
      const way = { x: (-(b.z - a.z) / length) * side, z: ((b.x - a.x) / length) * side };
      const start = { x: aim.x - way.x * 4, z: aim.z - way.z * 4 };
      const free = resolvePosition(start, all, world.bounds, 1.5);
      if (Math.hypot(free.x - start.x, free.z - start.z) > 0.01) continue;
      tried++;
      const { hits } = driveTown({ ...start, heading: Math.atan2(way.x, way.z), speed: 6 }, 2);
      assert.equal(hits.length, 1, `${a.id} ${b.id}`);
    }
  }
  assert.ok(tried >= 4, `${tried}`);
});

test("通路の茂みから草原の茂みへ、こすって通っても、衝突は1回", () => {
  for (const side of ["north", "east", "west"]) {
    for (const edge of [1, -1]) {
      const start = outward(side, 36, edge * 1.8);
      const aim = outward(side, 26, edge * 4.6);
      const { car, hits } = driveTown({ ...start, heading: Math.atan2(aim.x - start.x, aim.z - start.z), speed: 6 }, 2.5);
      assert.ok(Math.hypot(car.x, car.z) < 31, `継ぎ目を通り過ぎる ${side} ${edge}`);
      assert.equal(hits.length, 1, `${side} ${edge} ${hits.map((h) => h.target.id)}`);
    }
  }
});

test("円を並べた壁の、2本の中間へ正面からぶつかると、衝突は1回", () => {
  const { obstacles } = worldWith(row(6, (i) => ({ x: i, z: FAR_Z })));
  const wall = obstacles.filter((o) => o.z > 200);
  const middle = (wall[2].x + wall[3].x) / 2;
  const { hits } = ram(new Destruction(), wall, { speed: 6, x: middle, z: wall[0].z - 4, input: { forward: true } });
  assert.equal(hits.length, 1);
});

test("円を並べた壁に沿ってこすり続けても、衝突は1回", () => {
  const { obstacles } = worldWith(row(60, (i) => ({ x: 0, z: FAR_Z + i })));
  const wall = obstacles.filter((o) => o.z > 200);
  const { car, hits } = ram(new Destruction(), wall,
    { speed: 6, heading: 0.2, x: wall[0].x - 2.2, z: wall[0].z, seconds: 5, input: { forward: true } });
  assert.ok(car.z > wall[0].z + 20, `${car.z - wall[0].z}`);
  assert.equal(hits.length, 1);
});

test("止まったまま触れていた相手へ踏み込むと、最初の衝突として数える", () => {
  const wall = { minX: -5, maxX: 5, minZ: 5, maxZ: 6 };
  let car = collideCar({ ...parked, z: 3.61 }, [wall], 1000);
  assert.equal(car.hits.length, 0);
  car = collideCar({ ...car, speed: 3, z: car.z + 0.05 }, [wall], 1000);
  assert.equal(car.hits.length, 1);
});

test("触れている間は毎コマ、相手、向き、向かう速さ、当たった位置が分かる", () => {
  const wall = { minX: -5, maxX: 5, minZ: 5, maxZ: 6 };
  let { car } = ram(new Destruction(), [wall], { speed: 4 });
  for (let i = 0; i < 3; i++) {
    car = collideCar(driveCar(car, { forward: true }, DT), [wall], 1000);
    assert.equal(car.hits.length, 0);
    const [contact, ...rest] = car.contacts;
    assert.equal(rest.length, 0);
    assert.equal(contact.target, wall);
    assert.deepEqual(contact.direction, { x: 0, z: 1 });
    assert.ok(contact.speed > 0, `${contact.speed}`);
    assert.ok(Math.abs(contact.point.z - 5) < 1e-9 && contact.point.x === 0, JSON.stringify(contact.point));
  }
});

test("壊れずに当たった物は、受け持つ見た目へ hit で知らせる", () => {
  const destruction = new Destruction();
  const events = [];
  destruction.register(["hedge", "bush"], { hit: (e) => events.push(e), broke: () => events.push("broke") });
  const hedge = plant("hedge");
  ram(destruction, [hedge], { speed: 6 });
  assert.deepEqual(events.map((e) => [e.id, e.kind, e.target]), [["t:p0", "hedge", hedge]]);
  assert.ok(events[0].speed > 5 && events[0].direction.z === 1 && events[0].point);

  events.length = 0;
  ram(destruction, [plant("bush", { id: "t:p1" })], { speed: 6 });
  assert.deepEqual(events, ["broke"]);
  ram(destruction, [plant("statue", { id: "t:p2" })], { speed: 6 });
});

/** まわりに何もない所から、まっすぐぶつける。 */
function headOn(destruction, o, speed = TURBO_SPEED) {
  const [x, z] = "r" in o ? [o.x, o.z - o.r - 3] : [(o.minX + o.maxX) / 2, o.minZ - 3];
  return ram(destruction, [o], { speed, x, z, seconds: 1 });
}

test("家や名所などの置物、岩、切り株、苔むした岩、囲いの茂みは、最高速でもターボでも壊れず、手前で止まる", () => {
  const { destruction, events } = everything();
  destruction.register(["rock", "stump", "mossrock", "hedge"]);
  const plantIds = new Set(world.areas.flatMap((area) => area.plants.map((p) => p.id)));
  const kinds = ["rock", "stump", "mossrock", "hedge"];
  const solid = all.filter((o) => !plantIds.has(o.id) || kinds.includes(o.kind));
  for (const kind of kinds) assert.ok(solid.some((o) => o.kind === kind), kind);
  assert.ok(solid.some((o) => !plantIds.has(o.id) && "r" in o) && solid.some((o) => !("r" in o)));
  for (const o of solid) {
    assert.equal(destruction.fragilityOf(o), null, JSON.stringify(o));
    for (const speed of [MAX_SPEED, TURBO_SPEED]) {
      const { car, hits } = headOn(destruction, o, speed);
      assert.equal(hits[0].broke, false, JSON.stringify(o));
      assert.ok(car.z < ("r" in o ? o.z : o.minZ), JSON.stringify(o));
    }
  }
  assert.equal(events.length, 0);
});

test("壊せる物をいくら壊しても、ターボの車はエリアの外へ出られない", () => {
  const { destruction } = everything();
  for (const { center, half, name, obstacles, passages } of world.areas) {
    for (let i = 0; i < 90; i++) {
      const heading = (i / 90) * Math.PI * 2;
      let car = { ...parked, x: center.x, z: center.z, heading };
      for (let t = 0; t < 6; t += DT) {
        const solid = destruction.standing(obstacles);
        car = collideCar(driveCar(car, { forward: true }, DT, TURBO_SPEED), solid, world.bounds, destruction.fragilityOf);
        destruction.apply(car.hits, solid);
        const [dx, dz] = [Math.abs(car.x - center.x), Math.abs(car.z - center.z)];
        const inside = (dx ** 4 + dz ** 4) ** 0.25 < half - 1.5
          // 通路の先は隣のエリアで、そこも茂みに囲まれている
          // 両脇の茂みは、通路の中心から7m
          || passages.some((line) => distanceToLine(car, line) < 6.5)
          // 船着き場の出入り口は、桟橋の手前まで入れる
          || world.landings.some(({ from }) => Math.hypot(car.x - from.x, car.z - from.z) < 5)
          || world.areas.some((a) => a.center !== center && world.areaAt(car) === a);
        assert.ok(inside, `${name} ${i} (${car.x}, ${car.z})`);
      }
    }
  }
});

test("壊れた物のあった場所は、車もキャラも通れる", () => {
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
  assert.equal(wait(59), true);
  assert.equal(wait(1), false);
  assert.deepEqual(events.map(([type]) => type), ["broke", "restored"]);
  assert.equal(events[1][1].target, bush);
  assert.deepEqual(destruction.standing([bush]), [bush]);
});

test("60秒たっても、プレイヤーが近いうちは戻らず、離れると戻る", () => {
  const { bush, wait } = smashed();
  assert.equal(wait(60, { x: bush.x + 19, z: bush.z }), true);
  assert.equal(wait(DT, { x: bush.x + 21, z: bush.z }), false);
});

test("60秒たっても、その場所に車や人や仲間がいるうちは戻らない", () => {
  const { bush, wait } = smashed();
  assert.equal(wait(60, FAR, [{ x: bush.x + 1, z: bush.z, r: CAR_RADIUS }]), true);
  assert.equal(wait(DT, FAR, [{ x: bush.x + 3, z: bush.z, r: CAR_RADIUS }]), false);
});
