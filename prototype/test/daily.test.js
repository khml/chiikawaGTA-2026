import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { RUN_SPEED } from "../src/character.js";
import { DailyLog, dailiesFor, dayKeyOf, PER_DAY } from "../src/daily.ts";
import { BAND, earningOf } from "../src/economy.ts";
import { create } from "../src/features/daily.js";
import { MissionBoard } from "../src/missions.ts";
import { Later } from "../src/piecemeal.ts";
import { markOf, restorable, takeUp } from "../src/resume.ts";
import { createRouter } from "../src/route.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const router = createRouter(world.areas);
const YEAR = Array.from({ length: 365 }, (_, i) => dayKeyOf(new Date(2026, 11, 23 + i)));
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 町の広さと物から、歩いて行ける升目を塗る。依頼の作り方とは別に、行けることを確かめる。 */
function walkable({ areas, bounds }, cell = 0.5, body = 0.35) {
  const blocked = new Set();
  const key = (i, k) => `${i},${k}`;
  for (const o of areas.flatMap((area) => area.obstacles)) {
    const [minX, maxX, minZ, maxZ] = "r" in o ? [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r] : [o.minX, o.maxX, o.minZ, o.maxZ];
    for (let i = Math.ceil((minX - body) / cell); i <= (maxX + body) / cell; i++) {
      for (let k = Math.ceil((minZ - body) / cell); k <= (maxZ + body) / cell; k++) {
        if (!("r" in o) || Math.hypot(i * cell - o.x, k * cell - o.z) < o.r + body) blocked.add(key(i, k));
      }
    }
  }
  const inTown = (x, z) => bounds.some((b) => x >= b.minX + body && x <= b.maxX - body && z >= b.minZ + body && z <= b.maxZ - body);
  const start = areas.find((area) => area.notice).notice;
  const seen = new Set();
  const queue = [[Math.round(start.x / cell), Math.round(start.z / cell)]];
  while (queue.length) {
    const [i, k] = queue.pop();
    for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
      const id = key(a, b);
      if (seen.has(id) || blocked.has(id) || !inTown(a * cell, b * cell)) continue;
      seen.add(id);
      queue.push([a, b]);
    }
  }
  return (target, radius) => {
    const n = Math.ceil(radius / cell);
    const [i, k] = [Math.round(target.x / cell), Math.round(target.z / cell)];
    for (let a = i - n; a <= i + n; a++) {
      for (let b = k - n; b <= k + n; b++) {
        if (seen.has(key(a, b)) && between(target, { x: a * cell, z: b * cell }) < radius) return true;
      }
    }
    return false;
  };
}

/** いちばん遠いエリアの入口で受け、車を使わず走り通したときの秒数。 */
function secondsOnFoot({ stages }) {
  const length = (a, b) => router.route(a, b).length;
  const [first, ...rest] = stages.flatMap(({ targets }) => targets.filter(({ hidden }) => !hidden));
  let here = first;
  let total = Math.max(...world.areas.filter((area) => area.doorstep).map((area) => length(area.doorstep, first)));
  const left = [...rest];
  while (left.length) {
    left.sort((a, b) => between(here, a) - between(here, b));
    total += length(here, left[0]);
    here = left.shift();
  }
  return total / RUN_SPEED;
}

const year = YEAR.flatMap((day, i) => dailiesFor(day, world, { rod: i % 2 === 0 }).map((daily) => ({ day, rod: i % 2 === 0, ...daily })));

test("どの日も、違う型の依頼が3つ出て、1年で5つの型がすべて出る", () => {
  for (const day of YEAR) {
    for (const rod of [false, true]) {
      const types = dailiesFor(day, world, { rod }).map(({ type }) => type);
      assert.equal(new Set(types).size, PER_DAY, `${day} ${types}`);
    }
  }
  assert.equal(new Set(year.map(({ type }) => type)).size, 5);
});

test("同じ日は、開き直しても別のタブでも、同じ依頼になる", () => {
  const other = createWorld(Object.values(AREAS));
  const shape = (list) => JSON.stringify(list.map(({ type, about, mission }) =>
    [type, about, mission.reward, mission.seconds, mission.stages.map(({ targets }) => targets)]));
  for (const day of YEAR.slice(0, 20)) {
    assert.equal(shape(dailiesFor(day, other, { rod: true })), shape(dailiesFor(day, world, { rod: true })), day);
  }
});

test("釣り竿が無い日は釣りを出さず、ほかの依頼は竿の有無で中身が変わらない", () => {
  for (const day of YEAR.slice(0, 60)) {
    const [without, with_] = [false, true].map((rod) => dailiesFor(day, world, { rod }));
    assert.ok(without.every(({ type }) => type !== "fish"), day);
    for (const { type, about } of without) {
      assert.equal(with_.find((d) => d.type === type)?.about ?? about, about, day);
    }
  }
});

test("端末のその土地の日付で区切る", () => {
  assert.equal(dayKeyOf(new Date(2027, 0, 2, 0, 0)), "2027-01-02");
  assert.equal(dayKeyOf(new Date(2027, 0, 2, 23, 59)), "2027-01-02");
});

test("1年分のすべての依頼で、行き先へ歩いて行ける", () => {
  const reachable = walkable(world);
  for (const { day, mission } of year) {
    for (const { targets, radius = 1.8 } of mission.stages) {
      // 探し物は見つける距離まで近づけること
      for (const target of targets) assert.ok(reachable(target, target.hidden ? 1 : radius), `${day} ${mission.title} ${target.x},${target.z}`);
    }
  }
});

test("1年分のすべての依頼が、車がなくても時間内に終えられる", () => {
  for (const { day, mission } of year) {
    assert.ok(secondsOnFoot(mission) < mission.seconds, `${day} ${mission.title} ${secondsOnFoot(mission)} / ${mission.seconds}`);
  }
});

test("1年分のすべての依頼で、1分あたりに稼げる額が決めた幅に収まる", () => {
  for (const { day, mission } of year) {
    const { yen, perMinute } = earningOf(mission);
    assert.equal(yen, mission.reward);
    assert.ok(perMinute >= BAND.min && perMinute <= BAND.max, `${day} ${mission.title} ${perMinute}円/分`);
  }
});

test("草原だけの町でも、依頼が3つ出る", () => {
  const small = createWorld([AREAS.meadow]);
  for (const day of YEAR.slice(0, 30)) assert.equal(dailiesFor(day, small, { rod: true }).length, PER_DAY, day);
});

const memory = (value = null) => ({ read: () => value, write: (next) => ((value = structuredClone(next)), true) });

/** 依頼を受けて、段階ごとの出来事を起こして終える。 */
function playThrough(board, mission) {
  board.requested = mission;
  const player = { x: 1e6, z: 1e6 };
  assert.equal(board.update(0.1, player).type, "started");
  for (let i = 0; i < 20; i++) {
    const [target] = board.targets.filter((t) => !t.hidden);
    const goal = board.targets.find((t) => t.hidden) ?? target;
    Object.assign(player, { x: goal.x, z: goal.z });
    board.play?.snapped?.(player);
    board.play?.caught?.(player);
    const event = board.update(0.1, player);
    if (event?.type === "completed") return event;
  }
  assert.fail(`${mission.title}が終わらない`);
}

test("5つの型は、どれも受けてから終えるまで進み、書かれた額がもらえる", () => {
  for (const type of ["deliver", "collect", "find", "photo", "fish"]) {
    const { mission } = year.find((d) => d.type === type);
    const board = new MissionBoard([]);
    assert.equal(playThrough(board, mission).earned, mission.reward, type);
  }
});

test("写真と釣りは、離れた場所で撮っても釣っても終わらない", () => {
  for (const [type, act] of [["photo", "snapped"], ["fish", "caught"]]) {
    const board = new MissionBoard([]);
    board.requested = year.find((d) => d.type === type).mission;
    board.update(0.1, { x: 0, z: 0 });
    board.play[act]({ x: 1e6, z: 1e6 });
    assert.equal(board.update(0.1, { x: 1e6, z: 1e6 }), null, type);
  }
});

test("同じ日の同じ依頼の報酬は、別のタブで先に受け取っていたら払わない", () => {
  const drawer = memory();
  const wallet = { money: 0 };
  const [{ type, mission }] = dailiesFor(YEAR[0], world);
  const claim = () => new DailyLog(drawer).claim(YEAR[0], type);
  playThrough(new MissionBoard([], wallet), { ...mission, claim });
  assert.equal(wallet.money, mission.reward);
  assert.equal(playThrough(new MissionBoard([], wallet), { ...mission, claim }).earned, 0);
  assert.equal(wallet.money, mission.reward);
});

test("保存できない環境でも、開いている間は2回受け取れない", () => {
  const log = new DailyLog({ read: () => null, write: () => false });
  assert.ok(log.claim("2027-01-01", "find"));
  assert.ok(!log.claim("2027-01-01", "find"));
  assert.ok(log.claim("2027-01-02", "find"));
});

test("壊れた記録は、無かったことにする", () => {
  for (const broken of [1, "x", { days: { x: 1 }, taken: { day: 3 } }, { days: { "2027-01-01": { done: "find" } } }]) {
    const log = new DailyLog(memory(broken));
    assert.equal(log.taken, null);
    assert.ok(log.claim("2027-01-01", "find"));
  }
});

test("日の途中で釣り竿を買っても、その日の3つは変わらない", () => {
  const log = new DailyLog(memory());
  assert.equal(log.rodOn("2027-01-01", false), false);
  assert.equal(log.rodOn("2027-01-01", true), false);
  assert.equal(log.rodOn("2027-01-02", true), true);
});

test("受けている途中の依頼は、日をまたいで開き直しても、同じ日の組み立てから続けられる", () => {
  const [{ mission }] = dailiesFor(YEAR[0], world);
  const run = { title: mission.title, times: 0, stage: 0, timeLeft: 30, x: 0, z: 0, left: mission.stages[0].targets.map((_, i) => i) };
  const board = new MissionBoard([]);
  const before = new MissionBoard([]);
  before.requested = mission;
  before.update(0.1, { x: 1e6, z: 1e6 });
  const [again] = dailiesFor(YEAR[0], createWorld(Object.values(AREAS)));
  board.extras = [again.mission];
  run.mark = markOf(mission);
  const found = restorable(board, run, world.bounds);
  assert.equal(found, again.mission);
  takeUp(board, found, run);
  assert.equal(board.mission.title, mission.title);
  assert.equal(board.timeLeft, 30);
});

test("余った時間の上乗せが無く、遊ぶ周が進んでも制限時間は縮まない", () => {
  const [{ mission }] = dailiesFor(YEAR[0], world);
  const board = new MissionBoard([]);
  board.round = 3;
  board.requested = mission;
  board.update(0.1, { x: 1e6, z: 1e6 });
  assert.equal(board.timeLeft, mission.seconds);
});

/** 今日の依頼の一覧を後回しにする遊びと、その日付。 */
function feature(day) {
  globalThis.location = /** @type {any} */ ({ hash: `#day=${day}` });
  const records = new Map();
  const owned = new Set();
  const later = new Later();
  const board = new MissionBoard([]);
  const storage = { getItem: (key) => records.get(key) ?? null, setItem: (key, value) => records.set(key, value) };
  const daily = create({ storage, world, boards: [board], board, shop: { owned }, photoShots: 0, notice: { addRows() {}, hide() {} }, later });
  return { daily, board, owned, later };
}
const titles = (list) => list.map(({ type }) => type);

test("今日の依頼は、始めに作らず、一覧や途中の依頼を見たときにはそろっている", () => {
  const expected = titles(dailiesFor(YEAR[5], world));
  const { daily, board, later } = feature(YEAR[5]);
  assert.ok(later.works.length > 0);
  assert.deepEqual(board.extras.map(({ title }) => title), dailiesFor(YEAR[5], world).map(({ mission }) => mission.title));
  assert.deepEqual(titles(daily.today), expected);
  later.finish();
  assert.deepEqual(titles(daily.today), expected);
});

test("今日の依頼を少しずつ作っても、一度に作ったときと同じになり、日が替われば作り直す", () => {
  const { daily, later } = feature(YEAR[5]);
  later.run(0);
  globalThis.location.hash = `#day=${YEAR[6]}`;
  daily.step();
  later.finish();
  assert.equal(daily.day, YEAR[6]);
  assert.deepEqual(titles(daily.today), titles(dailiesFor(YEAR[6], world)));
});

test("今日の依頼を作る前に釣り竿を買っても、その日の3つは変わらない", () => {
  const day = YEAR.find((d) => titles(dailiesFor(d, world, { rod: true })).includes("fish"));
  const { daily, owned } = feature(day);
  owned.add("rod");
  assert.deepEqual(titles(daily.today), titles(dailiesFor(day, world)));
});
