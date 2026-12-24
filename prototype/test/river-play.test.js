import assert from "node:assert/strict";
import { test } from "node:test";
import { createBoat, HULL_RADIUS, mooring, stepBoat } from "../src/boat.ts";
import { BAND, START } from "../src/economy.ts";
import { COURSES, DRIFT, finishOf, GATHER_MOST, GATHER_SECONDS, Gathering, gatesOf, MISS_SECONDS, Race, readRiverRecords, RiverBook, startOf } from "../src/river-play.ts";
import { BRIDGE_PILLARS, gapToRiver, nearestOnRiver, onRiver } from "../src/river.ts";

const DT = 1 / 30;
const ids = Object.keys(COURSES);
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const launch = (id) => {
  const { x, z, heading } = mooring(startOf(id));
  return createBoat({ x, z }, heading);
};
const rowTo = (boat, goal) => {
  const off = angle(Math.atan2(goal.x - boat.x, goal.z - boat.z) - boat.heading);
  stepBoat(boat, { push: Math.abs(off) > 1.4 ? 0 : 1, steer: Math.max(-1, Math.min(1, off * 3)) }, DT);
};
/** 旗の間の真ん中を目がけてこぐ。aimed が false なら、旗を見ずに川の真ん中を下る。 */
function runRace(id, aimed = true) {
  const [boat, race] = [launch(id), new Race(id)];
  for (let t = 0; t < 240; t += DT) {
    const gate = race.gates[race.next];
    const { along } = nearestOnRiver(boat);
    rowTo(boat, gate.along - along < 9 && aimed ? gate.middle : onRiver(Math.min(gate.along + 3, along + 7)));
    const event = race.update(DT, boat);
    if (event?.type === "finished") return event;
  }
  return null;
}
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** いちばん近い、前にある物を追いかける。 */
function gather(seed, at = 150) {
  const start = onRiver(at);
  const boat = createBoat(start, start.heading);
  const game = new Gathering(boat, seeded(seed));
  while (game.left) {
    const ahead = game.items.filter((o) => Math.abs(angle(Math.atan2(o.x - boat.x, o.z - boat.z) - boat.heading)) < 1);
    const near = (o) => Math.hypot(o.x - boat.x, o.z - boat.z);
    rowTo(boat, (ahead.length ? ahead : [...game.items]).sort((a, b) => near(a) - near(b))[0]);
    game.update(DT, boat);
  }
  return game;
}

test("旗はすべて水の上に立ち、間は舟より広く、橋の柱から離れている", () => {
  for (const id of ids) {
    const gates = gatesOf(id);
    assert.equal(gates.at(-1).along, finishOf(id));
    for (const { poles, half } of gates) {
      assert.ok(half > HULL_RADIUS + 0.3);
      for (const pole of poles) {
        assert.ok(gapToRiver(pole) < -0.3, `${id} 岸に近い`);
        for (const o of BRIDGE_PILLARS) assert.ok(Math.hypot(o.x - pole.x, o.z - pole.z) > 0.5);
      }
    }
  }
});

test("どちらの川下りも、旗をすべて通って海まで行ける", () => {
  for (const id of ids) assert.equal(runRace(id)?.missed, 0, id);
});

test("旗を通りそこねても終わりまで続けられ、1本につき決まった秒数が増える", () => {
  const { missed, seconds } = runRace("fast", false);
  assert.ok(missed > 0);
  assert.ok(seconds > missed * MISS_SECONDS + 40);
});

test("時計は、こぎ出すまで動かない", () => {
  const [boat, race] = [launch("easy"), new Race("easy")];
  for (let t = 0; t < 5; t += DT) race.update(DT, boat);
  assert.equal(race.seconds, 0);
});

test("川の遊びで1分あたりに稼げる額は、決めた幅に収まる", (t) => {
  const within = (name, yen, seconds) => {
    const perMinute = (yen / (seconds + START)) * 60;
    t.diagnostic(`${name}: ${seconds.toFixed(0)}秒 ${yen}円 ${perMinute.toFixed(0)}円/分`);
    assert.ok(perMinute >= BAND.min && perMinute <= BAND.max, `${name} ${perMinute}`);
  };
  for (const id of ids) within(COURSES[id].name, COURSES[id].reward, runRace(id).seconds);
  for (const seed of [1, 2, 3, 4]) {
    const game = gather(seed);
    within(`流れもの集め（${game.total}こ）`, game.yen, GATHER_SECONDS);
  }
  within("流れもの集めの上限", GATHER_MOST, GATHER_SECONDS);
});

test("流れてくる物はいつも水の上にあり、川の両端でも集められる", () => {
  for (const at of [8, 150, 370]) {
    const start = onRiver(at);
    const boat = createBoat(start, start.heading);
    const game = new Gathering(boat, seeded(5));
    for (let t = 0; t < 20; t += DT) {
      game.update(DT, boat);
      for (const item of game.items) assert.ok(gapToRiver(item) < 0, `${at}m`);
    }
    assert.ok(gather(7, at).total > 3, `${at}m`);
  }
});

test("流れてくる物は、季節ごとに違う", () => {
  assert.equal(new Set(Object.values(DRIFT).flat()).size, 8);
});

test("時間は短いほう、集めた数は多いほうが残り、開き直しても消えない。壊れた記録は無いものとして読む", () => {
  let kept = null;
  const drawer = { read: () => kept, write: (value) => { kept = structuredClone(value); return true; } };
  const book = new RiverBook(drawer);
  assert.deepEqual([book.timed("easy", 50), book.timed("easy", 60), book.timed("easy", 45), book.gathered(9), book.gathered(4)], [true, false, true, true, false]);
  assert.deepEqual(new RiverBook(drawer).records, { times: { easy: 45, fast: 0 }, most: 9 });
  for (const saved of [null, "x", [], { times: 3, most: "9" }, { times: { easy: -1, fast: NaN }, most: Infinity }]) {
    assert.deepEqual(readRiverRecords(saved), { times: { easy: 0, fast: 0 }, most: 0 });
  }
});
