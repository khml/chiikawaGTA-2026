import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { AWAY_SECONDS, Lending } from "../src/borrow.ts";
import { CarDamage, WRECKED } from "../src/damage.ts";
import { ROAD_WIDTH } from "../src/layout.ts";
import { Traffic } from "../src/traffic.ts";
import { carCircles, forwardOf } from "../src/vehicle.ts";
import { VILLAGER_RADIUS } from "../src/villagers.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const DT = 1 / 30;
const FAR = { x: 500, z: 500 };
const townsWithTraffic = world.areas.filter((a) => a.traffic).map((a) => a.id);

function town(id = "meadow") {
  const area = world.areas.find((a) => a.id === id);
  return { area, traffic: new Traffic(area, area.traffic) };
}

function lendingOf(...towns) {
  const cars = [];
  const spare = { state: null, damage: new CarDamage() };
  return { cars, spare, towns, lending: new Lending(cars, spare, towns) };
}

const beside = (car) => {
  const f = forwardOf(car.heading);
  return { x: car.x + f.x * 2.2, z: car.z + f.z * 2.2 };
};

const borrow = ({ lending }, place, car = place.traffic.cars[0]) => {
  car.speed = 0;
  lending.lend({ town: place, car }, place.area.obstacles, world.bounds, beside(car));
  return car;
};

const run = (lending, seconds, player, { driving = false, traffic } = {}) => {
  for (let t = 0; t < seconds; t += DT) {
    traffic?.update(DT, [...lending.cars.flatMap((c) => carCircles(c.state)), ...lending.circles], player);
    lending.update(DT, { player, driving, visitor: null });
  }
};

test("止まっている町の車のそばでは、代わってもらえる", () => {
  const place = town();
  const { lending } = lendingOf(place);
  const [car] = place.traffic.cars;
  car.speed = 0;
  assert.equal(lending.offer(beside(car))?.car, car);
});

test("走っている車と、滑っている車と、傷みきった車には、代わってもらえない", () => {
  const place = town();
  const { lending } = lendingOf(place);
  const [car] = place.traffic.cars;
  const ask = () => lending.offer(beside(car))?.car === car;
  car.speed = 2;
  assert.equal(ask(), false);
  Object.assign(car, { speed: 0, push: { vx: 3, vz: 0, still: 0 } });
  assert.equal(ask(), false);
  delete car.push;
  car.damage.amount = WRECKED;
  assert.equal(ask(), false);
});

test("借りている間は町の車が1台減り、返すと元の台数に戻る", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  const count = place.traffic.cars.length;
  const car = borrow(all, place);
  assert.equal(place.traffic.cars.length, count - 1);
  assert.deepEqual(all.cars, [all.spare]);
  run(all.lending, 1, FAR);
  assert.equal(place.traffic.cars.length, count);
  assert.ok(place.traffic.cars.includes(car));
  assert.deepEqual(all.cars, []);
});

test("降りてそばにいる間は60秒まで借りていられ、そのあと離れて見えにくくなると返る", () => {
  const all = lendingOf(town());
  borrow(all, all.towns[0]);
  const near = () => ({ x: all.spare.state.x + 5, z: all.spare.state.z });
  run(all.lending, AWAY_SECONDS + 5, near());
  assert.ok(all.lending.loan);
  run(all.lending, DT, { x: all.spare.state.x + 15, z: all.spare.state.z });
  assert.equal(all.lending.loan, null);
});

test("運転している間は、何秒たっても返らない", () => {
  const all = lendingOf(town());
  borrow(all, all.towns[0]);
  run(all.lending, AWAY_SECONDS * 2, FAR, { driving: true });
  assert.ok(all.lending.loan);
});

test("別のエリアで返した車は、元のエリアの車として戻る", () => {
  const all = lendingOf(town("meadow"), town("beach"));
  const [meadow, beach] = all.towns;
  const counts = all.towns.map((t) => t.traffic.cars.length);
  const car = borrow(all, meadow);
  Object.assign(all.spare.state, { x: beach.area.center.x, z: beach.area.center.z });
  run(all.lending, 1, { x: beach.area.center.x + 25, z: beach.area.center.z });
  assert.deepEqual(all.towns.map((t) => t.traffic.cars.length), counts);
  assert.ok(meadow.traffic.cars.includes(car));
});

test("2台目を借りると、1台目はその場で返る", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  const count = place.traffic.cars.length;
  const first = borrow(all, place);
  const second = borrow(all, place);
  assert.ok(place.traffic.cars.includes(first));
  assert.ok(!place.traffic.cars.includes(second));
  assert.equal(place.traffic.cars.length, count - 1);
  assert.equal(all.cars.length, 1);
});

test("借りた車は、町の車の傷みを引き継ぎ、返すときに持ち帰る", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  place.traffic.cars[0].damage.amount = 30;
  const car = borrow(all, place);
  assert.equal(all.spare.damage.amount, 30);
  all.spare.damage.amount = 55;
  all.lending.giveBack(FAR);
  assert.equal(car.damage.amount, 55);
});

test("返した車の傷みは、町の車に戻ったあとも残る", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  const car = borrow(all, place);
  all.spare.damage.amount = 60;
  all.lending.giveBack(FAR);
  run(all.lending, 30, FAR, { traffic: place.traffic });
  assert.equal(car.damage.amount, 60);
});

test("傷みきって返した車は、直って町を走る", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  const car = borrow(all, place);
  all.spare.damage.amount = WRECKED;
  all.lending.giveBack(FAR);
  assert.ok(!car.damage.wrecked);
});

const gapTo = (p, o) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r
  : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

test("借りた車の住人は、交差点で借りても、車道の外の物のない所で待つ", () => {
  for (const id of townsWithTraffic) {
    const all = lendingOf(town(id));
    const [place] = all.towns;
    const { traffic, area } = place;
    let turns = 0;
    for (let n = 0; n < 40; n++) {
      for (let t = 0; t < 1.3; t += DT) traffic.update(DT, [], FAR);
      const car = traffic.cars.find((c) => c.route[0].kind === "turn") ?? traffic.cars[n % traffic.cars.length];
      if (car.route[0].kind === "turn") turns++;
      borrow(all, place, car);
      run(all.lending, 6, beside(all.spare.state), { driving: true });
      const { resident } = all.lending.loan;
      const at = `${id} ${resident.x},${resident.z}`;
      assert.ok(area.distanceToRoad(resident) > ROAD_WIDTH / 2 + VILLAGER_RADIUS, at);
      for (const wall of area.obstacles) assert.ok(gapTo(resident, wall) > VILLAGER_RADIUS - 0.01, `${at} ${JSON.stringify(wall)}`);
      all.lending.giveBack(FAR);
    }
    assert.ok(turns > 0, id);
  }
});

test("住人が待っていても、町の車は走り続ける", () => {
  for (const id of townsWithTraffic) {
    const all = lendingOf(town(id));
    const [place] = all.towns;
    borrow(all, place);
    const here = { x: all.spare.state.x, z: all.spare.state.z };
    Object.assign(all.spare.state, FAR);
    assertKeepsMoving(id, all, place.traffic, here, true);
  }
});

test("降りて20m離れると、60秒たたなくても返る", () => {
  const all = lendingOf(town());
  borrow(all, all.towns[0]);
  const away = (distance) => ({ x: all.spare.state.x + distance, z: all.spare.state.z });
  run(all.lending, 1, away(15));
  assert.ok(all.lending.loan);
  run(all.lending, DT, away(20));
  assert.equal(all.lending.loan, null);
});

test("60秒たっても、13mの近くにいる間は車が残る", () => {
  const all = lendingOf(town());
  borrow(all, all.towns[0]);
  run(all.lending, AWAY_SECONDS + 5, { x: all.spare.state.x + 13, z: all.spare.state.z });
  assert.ok(all.lending.loan);
});

test("戻す車線に空きがない間は、借りた車が残り、空けば返る", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  borrow(all, place);
  const { lanes } = place.traffic;
  place.traffic.lanes = [];
  run(all.lending, 1, FAR);
  assert.deepEqual(all.cars, [all.spare]);
  place.traffic.lanes = lanes;
  run(all.lending, DT, FAR);
  assert.deepEqual(all.cars, []);
});

test("バスがいる所へは、借りた車を戻さない", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  borrow(all, place);
  const vehicles = place.traffic.lanes.map((lane) => ({ ...lane.points[Math.floor(lane.points.length / 2)], r: 3 }));
  all.lending.update(DT, { player: FAR, driving: false, visitor: null, vehicles });
  assert.deepEqual(all.cars, [all.spare]);
  all.lending.update(DT, { player: FAR, driving: false, visitor: null });
  assert.deepEqual(all.cars, []);
});

test("戻す車線に空きがないまま次の車を借りても、前の車はあとで町へ戻る", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  const count = place.traffic.cars.length;
  const first = borrow(all, place);
  const { lanes } = place.traffic;
  place.traffic.lanes = [];
  borrow(all, place);
  assert.equal(all.cars.length, 1);
  assert.ok(!place.traffic.cars.includes(first));
  place.traffic.lanes = lanes;
  run(all.lending, DT, FAR, { driving: true });
  assert.ok(place.traffic.cars.includes(first));
  assert.equal(place.traffic.cars.length, count - 1);
});

function turning(id) {
  const all = lendingOf(town(id));
  const [place] = all.towns;
  const { traffic } = place;
  const player = { x: place.area.center.x + 200, z: 0 };
  for (let t = 0; t < 60 && !traffic.cars.some((c) => c.route[0].kind === "turn"); t += DT) traffic.update(DT, [], player);
  const car = traffic.cars.find((c) => c.route[0].kind === "turn");
  assert.ok(car, id);
  const count = traffic.cars.length;
  borrow(all, place, car);
  return { all, traffic, player, count };
}

/** 10分走らせて、最後の1分にどの町の車も走ったことを確かめる。 */
function assertKeepsMoving(id, all, traffic, player, driving) {
  const moved = new Map();
  for (let t = 0; t < 600; t += DT) {
    run(all.lending, DT, player, { traffic, driving });
    for (const c of traffic.cars) if (c.speed > 1) moved.set(c, t);
  }
  for (const c of traffic.cars) assert.ok(moved.get(c) > 540, `${id} ${moved.get(c)}`);
}

test("交差点で代わってもらって走り去ると、ほかの町の車は10分間走り続ける", () => {
  for (const id of townsWithTraffic) {
    const { all, traffic, player } = turning(id);
    // 近くにいる間は詰まった車が作り直されないので、順番が残れば止まったままになる
    const here = { x: all.spare.state.x, z: all.spare.state.z };
    Object.assign(all.spare.state, { x: player.x, z: player.z });
    assertKeepsMoving(id, all, traffic, here, true);
  }
});

test("交差点で代わってもらってそのまま離れても、車は町へ戻り、10分間どの車も動けなくならない", () => {
  for (const id of townsWithTraffic) {
    const { all, traffic, player, count } = turning(id);
    // 持ち主が車のそばを離れないうちは、車は交差点に残る
    run(all.lending, AWAY_SECONDS, { x: all.spare.state.x + 6, z: all.spare.state.z }, { traffic });
    assertKeepsMoving(id, all, traffic, player, false);
    assert.equal(traffic.cars.length, count, id);
  }
});

test("借りた車は、画面に映っている間は返さず、返すときも映らない車線へ置く", () => {
  const all = lendingOf(town());
  const [place] = all.towns;
  const car = borrow(all, place);
  let watching = true;
  const seen = (p) => (watching ? true : p.x < 0);
  const step = () => all.lending.update(DT, { player: FAR, driving: false, visitor: null, seen });
  step();
  assert.ok(all.lending.loan);
  watching = false;
  Object.assign(all.spare.state, { x: 10 });
  step();
  assert.equal(all.lending.loan, null);
  assert.ok(car.x >= 0);
});
