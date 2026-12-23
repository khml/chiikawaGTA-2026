import assert from "node:assert/strict";
import { test } from "node:test";
import { Car } from "../src/car.js";
import { CAR_TYPES, COLORS, Garage, GARAGE_CARS, GOLD, SLOTS, topSpeedOf } from "../src/car-types.ts";
import { openDrawer } from "../src/drawer.ts";
import * as AREAS from "../src/areas/index.js";
import { CHASE_SECONDS } from "../src/areas/field/boss.ts";
import { MissionBoard } from "../src/missions.ts";
import { carCircles, driveCar, MAX_SPEED, TURBO_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const DT = 1 / 60;
const { areas } = createWorld(Object.values(AREAS));
const kinds = Object.entries(CAR_TYPES);
const still = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };

/** 同じ操作を seconds 秒続けたあとの車。 */
function run(traits, input, seconds, car = still) {
  for (let t = 0; t < seconds; t += DT) car = driveCar(car, input, DT, topSpeedOf(traits, false), traits);
  return car;
}

test("いつもの車は、性能の表を渡さないときと同じ動きになる", () => {
  let [plain, typed] = [still, still];
  for (const input of [{ forward: true }, { forward: true, left: true }, { back: true }, { brake: true }]) {
    for (let i = 0; i < 90; i++) {
      plain = driveCar(plain, input, DT);
      typed = driveCar(typed, input, DT, topSpeedOf(CAR_TYPES.standard, false), CAR_TYPES.standard);
    }
    assert.deepEqual(typed, plain);
  }
});

test("いちばん速いのは、はやて車。ターボは、どの車も同じ割合で速くする", () => {
  const speeds = kinds.map(([id, type]) => [id, run(type, { forward: true }, 6).speed]).sort((a, b) => b[1] - a[1]);
  assert.equal(speeds[0][0], "hayate");
  assert.equal(topSpeedOf(CAR_TYPES.standard, true), TURBO_SPEED);
  for (const [, type] of kinds) assert.ok(Math.abs(topSpeedOf(type, true) / topSpeedOf(type, false) - TURBO_SPEED / MAX_SPEED) < 1e-9);
});

test("まめ車は、ほかのどの車より小さく回れる", () => {
  const turned = kinds.map(([id, type]) => {
    const fast = run(type, { forward: true }, 3);
    return [id, run(type, { forward: true, left: true }, 1, fast).heading / fast.speed];
  }).sort((a, b) => b[1] - a[1]);
  assert.equal(turned[0][0], "mame");
});

test("荷物を2つ積めるのは、にもつ車だけ", () => {
  assert.deepEqual(kinds.filter(([, type]) => type.cargo === 2).map(([id]) => id), ["nimotsu"]);
});

test("重さは、まめ車、はやて車、いつもの車、のはら車、にもつ車の順に重くなる", () => {
  assert.deepEqual([...kinds].sort(([, a], [, b]) => a.weight - b.weight).map(([id]) => id),
    ["mame", "hayate", "standard", "nohara", "nimotsu"]);
  assert.equal(CAR_TYPES.standard.weight, 1);
});

test("重さは、走り方（加速、曲がり、止まり方、最高速）を変えない", () => {
  for (const [, type] of kinds) {
    for (const input of [{ forward: true }, { forward: true, left: true }, { brake: true }]) {
      assert.deepEqual(run(type, input, 1.5), run({ ...type, weight: type.weight * 2 }, input, 1.5));
    }
  }
});

const plain = { color: null, flag: null, rack: null, sticker: null, light: null };
const bounds = [{ minX: -500, maxX: 500, minZ: -500, maxZ: 500 }];
const makeCar = (type, extras = {}) => {
  const car = new Car("#ffffff", 0, 0, 0);
  car.setStyle({ ...plain, type, ...extras });
  car.topSpeed = topSpeedOf(car.traits, false);
  return car;
};

test("草の上では、いつもの車とのはら車は遅くならず、はやて車がいちばん遅くなる", () => {
  const cruise = (id, rough) => {
    const car = makeCar(id);
    car.onRough = rough;
    for (let t = 0; t < 6; t += DT) car.update(DT, { forward: true }, [], bounds);
    return car.state.speed;
  };
  const kept = Object.fromEntries(kinds.map(([id]) => [id, cruise(id, true) / cruise(id, false)]));
  assert.ok(Math.abs(kept.standard - 1) < 1e-9 && Math.abs(kept.nohara - 1) < 1e-9);
  assert.equal(Object.entries(kept).sort((a, b) => a[1] - b[1])[0][0], "hayate");
});

test("茂みを壊したとき、のはら車は、いつもの車より速さを失わない", () => {
  const bush = { x: 0, z: 5, r: 0.5, fragility: { speed: 1, drag: 0.4 } };
  /** 壊したコマで残った速さの割合。 */
  const kept = (id) => {
    const car = makeCar(id);
    for (let t = 0; t < 3; t += DT) {
      const before = car.state.speed;
      car.update(DT, { forward: true }, [bush], bounds, (o) => o.fragility);
      if (car.state.hits.length) return car.state.speed / before;
    }
    return 0;
  };
  assert.ok(kept("nohara") > kept("standard") + 0.2, `${kept("nohara")} ${kept("standard")}`);
});

test("どの車と飾りでも、当たり判定と座る場所は変わらない", () => {
  const plain = new Car("#ffffff", 0, 0, 0);
  for (const [type] of kinds) {
    const car = new Car("#ffffff", 0, 0, 0);
    car.setStyle({ type, color: null, flag: "on", rack: "on", sticker: "star", light: "sky" });
    assert.deepEqual(car.circles, carCircles(plain.state).map((c) => ({ ...c, kind: "car" })));
    for (let i = 0; i < 4; i++) assert.deepEqual(car.seat(i), plain.seat(i));
  }
});

test("種類と飾りを付けても、車1台の三角形は、いつもの車の1.2倍以内", () => {
  const triangles = (car) => {
    let count = 0;
    car.object.traverse((o) => {
      if (o.isMesh) count += (o.geometry.index ?? o.geometry.attributes.position).count / 3;
    });
    return count;
  };
  const base = triangles(new Car("#ffffff", 0, 0, 0));
  for (const [type] of kinds) {
    for (const sticker of ["star", "flower"]) {
      const car = new Car("#ffffff", 0, 0, 0);
      car.setStyle({ type, color: null, flag: "on", rack: "on", sticker, light: null });
      assert.ok(triangles(car) <= base * 1.2, `${type} ${sticker} ${triangles(car)}/${base}`);
    }
  }
});

const memory = () => {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
};
const garageOf = (storage, money = 5000) => new Garage({ money }, openDrawer(storage, "garage"));

test("最初は3台とも、いつもの車と元の色で、金色の塗装を使っていれば金色", () => {
  const garage = garageOf(memory());
  for (let i = 0; i < GARAGE_CARS; i++) {
    assert.equal(garage.styleOf(i).type, "standard");
    assert.equal(garage.paintOf(i, { goldOn: false, goldOwned: false }), COLORS[i].hex);
    assert.equal(garage.paintOf(i, { goldOn: true, goldOwned: true }), GOLD);
  }
});

test("一度買った物は3台で使え、代金は1回だけ。お金が足りなければ変わらない", () => {
  const garage = garageOf(memory(), 700);
  assert.equal(garage.choose(0, "type", "mame"), "bought");
  assert.equal(garage.choose(1, "type", "mame"), "set");
  assert.equal(garage.wallet.money, 100);
  assert.equal(garage.choose(2, "type", "hayate"), null);
  assert.equal(garage.styleOf(2).type, "standard");
  assert.equal(garage.wallet.money, 100);
});

test("選んだ車と飾りは、開き直しても残る", () => {
  const storage = memory();
  const garage = garageOf(storage);
  const chosen = { type: "nimotsu", color: "green", flag: "on", rack: "on", sticker: "flower", light: "peach" };
  for (const [slot, id] of Object.entries(chosen)) assert.equal(garage.choose(1, slot, id), SLOTS[slot].items.find((i) => i.id === id).price ? "bought" : "set");
  const again = garageOf(storage);
  assert.deepEqual(again.styleOf(1), chosen);
  assert.equal(again.choose(0, "flag", "on"), "set");
});

test("壊れた記録や、買っていない物が選ばれた記録からは、元の姿で始まる", () => {
  for (const saved of ["{", "3", JSON.stringify({ owned: 1, cars: [{ type: "hayate", color: "nothing" }, null] })]) {
    const garage = garageOf({ getItem: () => saved, setItem() {} });
    assert.equal(garage.styleOf(0).type, "standard");
    assert.equal(garage.styleOf(0).color, null);
  }
});

test("金色は持っていれば車ごとに選べ、金色の塗装を使い始めると3台とも金色になる", () => {
  const garage = garageOf(memory());
  assert.equal(garage.choose(0, "color", "gold", () => false), null);
  assert.equal(garage.choose(0, "color", "gold", () => true), "set");
  assert.equal(garage.paintOf(0, { goldOn: false, goldOwned: true }), GOLD);
  garage.choose(1, "color", "red");
  garage.syncGold(true);
  assert.equal(garage.paintOf(1, { goldOn: true, goldOwned: true }), GOLD);
  garage.choose(1, "color", "red");
  garage.syncGold(true);
  assert.notEqual(garage.paintOf(1, { goldOn: true, goldOwned: true }), GOLD);
});

const slowest = Math.min(...kinds.map(([, type]) => type.maxSpeed));

test("いちばん遅い車でも、レースや配達は、一番きつい制限時間に間に合う", () => {
  const speed = 4 * (slowest / MAX_SPEED);
  const timed = areas.flatMap((area) => area.missions).filter(({ seconds, stages }) => seconds && stages.every((s) => !s.onFoot));
  assert.ok(timed.length > 5);
  for (const mission of timed) {
    let here = mission.start;
    let seconds = 0;
    for (const stage of mission.stages) {
      // 旗のレースは、順番どおりに2周する
      const race = mission.title === "旗めぐりレース";
      // タイムトライアルは、同じ所を通って折り返す順のまま
      const ordered = race || mission.title === "大通りタイムトライアル";
      const left = race ? [...stage.targets, ...stage.targets] : [...stage.targets];
      while (left.length) {
        const cost = (t) => Math.abs(t.x - here.x) + Math.abs(t.z - here.z);
        if (!ordered) left.sort((a, b) => cost(a) - cost(b));
        seconds += cost(left[0]) / speed;
        here = left.shift();
      }
    }
    assert.ok(seconds < mission.seconds * 0.8, `${mission.title}: ${seconds.toFixed(1)}/${mission.seconds}`);
  }
});

test("いちばん遅い車でも、逃げるキメラを追って疲れさせられる", () => {
  const field = areas.find((area) => area.id === "field");
  const boss = field.missions.find(({ title }) => title === "キメラを追え");
  const board = new MissionBoard(field.missions);
  board.finished.set(boss.unlock.title, boss.unlock.times);
  board.offers.get("explorer").turn = 1;
  board.accept("explorer");
  board.update(DT, boss.start);
  const me = { ...boss.stages[0].targets[0], driving: true };
  board.update(DT, me);
  const [foe] = board.play.foes;
  // キメラは、次のコマで道の上に現れる
  board.update(DT, me);
  let seconds = 0;
  for (; foe.state !== "tired" && seconds < 120; seconds += DT) {
    const gap = Math.hypot(foe.x - me.x, foe.z - me.z);
    const step = Math.max(0, Math.min(gap - 5, slowest * 0.8 * DT)) / gap;
    me.x += (foe.x - me.x) * step;
    me.z += (foe.z - me.z) * step;
    board.update(DT, me);
  }
  assert.ok(seconds >= CHASE_SECONDS && seconds < 90, `${seconds}秒`);
});
