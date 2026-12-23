import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { meadow as meadowArea } from "../src/areas/meadow/index.js";
import { MARK_RADIUS, TIME_TRIAL } from "../src/areas/meadow/time-trial.ts";
import { BAND, earningOf } from "../src/economy.ts";
import { create as createBoulevard } from "../src/features/boulevard.js";
import { MissionBoard, SECONDS_BONUS } from "../src/missions.ts";
import { markOf, restorable, takeUp } from "../src/resume.ts";
import { createWorld } from "../src/world.js";

const { areas: [meadow], bounds } = createWorld([meadowArea]);
const trial = meadow.missions.find(({ title }) => title === TIME_TRIAL.title);
const index = 3;
const { start, seconds, reward } = trial;
const marks = trial.stages[0].targets;
const away = { x: 500, z: 500 };
const car = (p) => ({ x: p.x, z: p.z, driving: true });

function started(board = new MissionBoard(meadow.missions)) {
  board.index = index;
  board.update(0.1, away);
  assert.equal(board.update(0.1, car(start)).type, "started");
  return board;
}

/** 印ごとに legs 秒かけて走りきり、最後の知らせを返す。 */
function finish(board, legs = 8, step = () => {}) {
  let event;
  for (const mark of marks) {
    step();
    event = board.update(legs, car(mark));
  }
  step();
  return event;
}

const memory = (kept = new Map()) => ({
  kept, getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value),
});
const recordIn = (storage) => JSON.parse(storage.kept.get("chiikawa-town:boulevard") ?? "null")?.best;

/** 町の遊びのうち、記録に要る所だけを動かす。 */
function town(storage) {
  const board = new MissionBoard(meadow.missions);
  const feature = createBoulevard({
    areas: [meadow], views: [{ traffic: { time: 0, circles: [] } }], boards: [board], storage, cars: [], near: [],
    features: { get: () => undefined }, leader: { position: away }, scene: new THREE.Scene(),
  });
  return { board, step: () => feature.step(0, { indoors: false, paused: false }) };
}

test("タイムトライアルは草原の順番の依頼の4番目で、これまでの3件は変わらない", () => {
  const order = new MissionBoard(meadow.missions).missions;
  assert.equal(order[index].title, TIME_TRIAL.title);
  assert.deepEqual(order.slice(0, index).map((m) => [m.title, m.start, m.stages.map((s) => s.targets), m.seconds, m.reward]),
    new MissionBoard(meadowArea.missions).missions.slice(0, index)
      .map((m) => [m.title, m.start, m.stages.map((s) => s.targets), m.seconds, m.reward]));
  assert.deepEqual(order.slice(0, index).map((m) => [m.title, m.seconds, m.reward]),
    [["おにぎり配達", 60, 100], ["お花のお届け", 80, 140], ["草むしり", 60, 150]]);
});

test("始まりは大通りの道の外にあり、走るだけでは始まらない", () => {
  assert.ok(meadow.roadGap(start) > 0, `${meadow.roadGap(start)}`);
});

test("印は1つずつ順に出て、東の端で折り返して戻ると成功し、残り時間の上乗せが付く", () => {
  const board = started();
  assert.deepEqual(board.targets, [marks[0]]);
  assert.ok(marks[1].x > marks[0].x && marks[3].x < marks[0].x);
  assert.equal(board.update(1, car(marks[1])), null, "順番を飛ばしても進まない");
  const texts = marks.slice(0, -1).map((mark, i) => {
    const event = board.update(8, car(mark));
    assert.deepEqual(board.targets, [marks[i + 1]]);
    return event.text;
  });
  assert.equal(texts[1], "折り返し！");
  const result = board.update(8, car(marks.at(-1)));
  assert.equal(result.type, "completed");
  assert.equal(result.earned, reward + (seconds - 33) * SECONDS_BONUS);
  assert.match(result.note, /タイム33\.0秒/);
});

test("道の端を通っても印を取れる", () => {
  const board = started();
  const [mark] = marks;
  assert.equal(board.update(1, car({ x: mark.x, z: mark.z + 5 })).type, "progress");
  assert.ok(MARK_RADIUS > 5);
});

test("車を降りたままでは印が進まない", () => {
  const board = started();
  assert.equal(board.update(1, { ...car(marks[0]), driving: false }), null);
  assert.equal(board.text, "車に乗ろう");
});

test("時間切れは失敗で、報酬も記録も残らず、もう一度挑める", () => {
  const storage = memory();
  const { board, step } = town(storage);
  started(board);
  step();
  board.update(1, car(marks[0]));
  assert.equal(board.update(seconds, car(marks[1])).type, "failed");
  step();
  assert.equal(board.money, 0);
  assert.equal(recordIn(storage), undefined);
  started(board);
  assert.deepEqual(board.targets, [marks[0]]);
});

test("最高記録は速くなったときだけ書き換わり、成功の知らせで比べられ、開き直しても残る", () => {
  const storage = memory();
  const first = town(storage);
  started(first.board);
  assert.doesNotMatch(finish(first.board, 8, first.step).note, /記録/);
  const slowest = recordIn(storage);
  assert.ok(Math.abs(slowest - 32) < 0.2, `${slowest}`);

  const again = town(storage);
  started(again.board);
  assert.match(finish(again.board, 6, again.step).note, /新記録/);
  const fastest = recordIn(storage);
  assert.ok(fastest < slowest);

  started(again.board);
  assert.match(finish(again.board, 10, again.step).note, new RegExp(`最高記録${fastest.toFixed(1)}秒`));
  assert.equal(recordIn(storage), fastest);
});

test("バスに乗っていた時間も、タイムに数える", () => {
  const storage = memory();
  const { board, step } = town(storage);
  started(board);
  step();
  board.update(10, { ...away, aboard: true });
  finish(board, 5, step);
  assert.ok(Math.abs(recordIn(storage) - 30) < 0.2, `${recordIn(storage)}`);
});

test("途中から再開しても、タイムは受けてから使った時間のまま", () => {
  const storage = memory();
  const { board, step } = town(storage);
  const run = { title: trial.title, stage: 0, left: [], timeLeft: 20, times: 0, x: 0, z: -46 };
  const mission = restorable(board, { ...run, mark: markOf(trial) }, bounds);
  assert.equal(mission, trial);
  takeUp(board, mission, run);
  step();
  finish(board, 2, step);
  assert.ok(Math.abs(recordIn(storage) - (seconds - 20 + 8)) < 0.2, `${recordIn(storage)}`);
});

test("保存できない所や壊れた記録でも遊べる", () => {
  for (const storage of [null, { getItem: () => "{", setItem() {} }, { getItem: () => '{"best":-1}', setItem() {} }]) {
    const { board, step } = town(storage);
    started(board);
    assert.equal(finish(board, 8, step).type, "completed");
  }
});

test("いちばん遅い車の平均の速さでも、一番縮んだ制限時間に間に合う", () => {
  let here = start;
  let length = 0;
  for (const mark of marks) {
    length += Math.abs(mark.x - here.x) + Math.abs(mark.z - here.z);
    here = mark;
  }
  assert.ok(length / 3.6 < seconds * 0.7, `${length}`);
});

test("報酬は、1分あたりに稼げる額の決めた幅に入る", () => {
  const { perMinute } = earningOf(trial);
  assert.ok(perMinute >= BAND.min && perMinute <= BAND.max, `${perMinute}`);
});
