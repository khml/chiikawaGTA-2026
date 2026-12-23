import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import {
  APPEAR_DISTANCE, BOSS_BODY, bossMission, bossRoute, CHASE_REACH, CHASE_SECONDS, HITS, LOST_REACH, LOST_SECONDS, TIRED_SECONDS,
} from "../src/areas/field/boss.js";
import { pointOn } from "../src/layout.js";
import { MissionBoard } from "../src/missions.ts";
import { Traffic } from "../src/traffic.ts";
import { MAX_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const DT = 1 / 30;
const { areas } = createWorld(Object.values(AREAS));
const areaOf = (id) => areas.find((area) => area.id === id);
const [field, forest, meadow] = ["field", "forest", "meadow"].map(areaOf);
const boss = field.missions.find(({ unlock }) => unlock);
const plaza = boss.stages[0].targets[0];
const route = bossRoute(forest, meadow);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 受けて、森の広場に着いた所から始める。 */
function begin() {
  const board = new MissionBoard(field.missions, { money: 100 });
  board.finished.set(boss.unlock.title, boss.unlock.times);
  board.offers.get("explorer").turn = 1;
  board.accept("explorer");
  board.update(DT, boss.start);
  board.update(DT, { ...plaza, driving: true });
  return board;
}

/** 車で、キメラの後ろを追い続ける。車は最高速より速くは動けない。 */
function pursue(board, me, until, limit = 200, keep = 5) {
  const [foe] = board.play.foes;
  let seconds = 0;
  for (; !until() && seconds < limit; seconds += DT) {
    const far = gap(foe, me) - keep;
    if (far > 0) {
      const step = Math.min(far, MAX_SPEED * 0.8 * DT) / gap(foe, me);
      me.x += (foe.x - me.x) * step;
      me.z += (foe.z - me.z) * step;
    }
    board.update(DT, { ...me, driving: true });
  }
  return seconds;
}

/** 止まったキメラのそばで車を降り、つつく。 */
function pokeUntilDone(board) {
  const [foe] = board.play.foes;
  let event = null;
  for (let t = 0; t < 20 && board.active; t += DT) {
    board.play.action?.use();
    event = board.update(DT, { x: foe.x + 1.8, z: foe.z }) ?? event;
  }
  return event;
}

const tired = (board) => () => board.play.foes[0].state === "tired";

/** 受けて、すぐに終えたことにする。 */
function finishNext(board) {
  board.accept("explorer");
  board.update(DT, boss.start);
  const { title } = board.mission;
  board.stageIndex = board.mission.stages.length - 1;
  board.finishStage(0);
  return title;
}

test("探検家は、怖いやつの討伐を3回、キメラ、旗めぐりの順に頼み、そのあとは1回ずつ頼む", () => {
  const board = new MissionBoard(field.missions);
  const [hunt, tour] = [boss.unlock.title, "5つのエリアの旗めぐり"];
  assert.deepEqual(Array.from({ length: 8 }, () => finishNext(board)), [hunt, hunt, hunt, boss.title, tour, hunt, boss.title, tour]);
});

test("キメラの制限時間は、はじめて受けるときは縮まない", () => {
  assert.equal(begin().seconds, boss.seconds);
});

test("車で近くを走り続けると疲れて止まり、降りて3回つつくと、お金と木の実の置物がもらえる", () => {
  const board = begin();
  const seconds = pursue(board, { ...plaza }, tired(board));
  assert.ok(seconds >= CHASE_SECONDS && seconds < 60, `${seconds}秒`);
  const event = pokeUntilDone(board);
  assert.deepEqual([event.type, event.gift], ["completed", "acorn"]);
  assert.ok(event.earned >= boss.reward);
});

test("走っている間はつつけず、3回つつくまでは終わらない", () => {
  const board = begin();
  const [foe] = board.play.foes;
  pursue(board, { ...plaza }, () => foe.state === "run");
  assert.equal(board.play.action, null);
  pursue(board, { ...plaza }, tired(board));
  for (let hit = 1; hit < HITS; hit++) {
    board.update(1, { x: foe.x, z: foe.z + 2 });
    board.play.action.use();
    assert.equal(foe.hp, HITS - hit);
    assert.ok(board.active && !["dizzy", "flee"].includes(foe.state));
  }
});

test("森や草原の無い世界では、キメラの依頼が出ない", () => {
  for (const out of ["forest", "meadow"].filter((id) => AREAS[id].side)) {
    const world = createWorld(Object.values(AREAS).filter(({ id }) => id !== out));
    assert.ok(!world.areas.flatMap(({ missions }) => missions).some(({ title }) => title === boss.title), out);
  }
});

test("おうちの無い世界では、お礼はお金だけになる", () => {
  const homeless = areas.map((area) => ({ ...area, landmarks: area.landmarks.filter(({ kind }) => kind !== "home") }));
  const [mission] = bossMission(homeless, boss.start);
  assert.ok(mission.reward > 0 && !mission.gift && !mission.thanks.includes("置物"));
});

test("車に乗ったままでは、止まったキメラをつつけない", () => {
  const board = begin();
  const [foe] = board.play.foes;
  pursue(board, { ...plaza }, tired(board));
  board.update(DT, { x: foe.x, z: foe.z + 2, driving: true });
  board.play.action.use();
  assert.equal(foe.hp, HITS);
});

test("つつかずにいると、しばらくしてまた走り出し、もう一度追えば終えられる", () => {
  const board = begin();
  const [foe] = board.play.foes;
  const me = { ...plaza };
  pursue(board, me, tired(board));
  const rest = pursue(board, me, () => foe.state === "run");
  assert.ok(Math.abs(rest - TIRED_SECONDS) < 0.2, `${rest}`);
  pursue(board, me, tired(board));
  assert.equal(pokeUntilDone(board).type, "completed");
});

test("見失っても、しばらくすると近くの道に戻ってきて、追い直して終えられる", () => {
  const board = begin();
  const [foe] = board.play.foes;
  // 車が壊れて動けない人の代わりに、草原の道ばたで待つ
  const me = { ...meadow.nodes.C };
  let gone = 0;
  let longest = 0;
  for (let t = 0; t < 60; t += DT) {
    board.update(DT, { ...me, driving: false });
    gone = gap(foe, me) > LOST_REACH ? gone + DT : 0;
    longest = Math.max(longest, gone);
  }
  assert.ok(longest < LOST_SECONDS + 3, `${longest}`);
  pursue(board, me, tired(board));
  assert.equal(pokeUntilDone(board).type, "completed");
});

test("広場のどこに着いても、キメラは車から離れた所に現れる", () => {
  for (const [x, z] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
    const play = boss.stages[1].play();
    const me = { x: plaza.x + x, z: plaza.z + z, driving: true };
    play.update(DT, me);
    assert.ok(gap(play.foes[0], me) >= APPEAR_DISTANCE - 0.01, `${x},${z}`);
  }
});

test("目を回したあとは、追いかけるよう促さず、木の実を残して離れていく", () => {
  const board = begin();
  const { play } = board;
  const [foe] = play.foes;
  pursue(board, { ...plaza }, tired(board));
  for (let t = 0; t < 10 && foe.state !== "flee"; t += DT) {
    play.action?.use();
    board.update(DT, { x: foe.x + 1.8, z: foe.z });
  }
  assert.ok(!play.text.includes("追いかけよう") && !play.targets.length);
  for (let t = 0; t < 1; t += DT) board.update(DT, { x: play.nut.x + 1.8, z: play.nut.z });
  assert.ok(gap(foe, play.nut) > 3);
});

test("戻ってくる所は、画面に映らない所を選ぶ", () => {
  const board = begin();
  const [foe] = board.play.foes;
  const me = { ...meadow.nodes.C };
  const seen = (p) => p.x > me.x;
  let back = null;
  for (let t = 0; t < 30 && !back; t += DT) {
    const before = { x: foe.x, z: foe.z };
    board.update(DT, { ...me, driving: false, seen });
    if (gap(before, foe) > 3) back = { x: foe.x, z: foe.z };
  }
  assert.ok(back && !seen(back), JSON.stringify(back));
});

test("時間切れになると、お金を減らさずに、森の広場から時間を戻してやり直せる", () => {
  const board = begin();
  const event = board.update(boss.seconds + 1, { ...meadow.nodes.C, driving: false });
  assert.ok(event.text.includes("もう一度"));
  assert.ok(board.active && board.money === 100 && board.timeLeft === board.seconds);
  board.update(DT, { ...plaza, driving: true });
  assert.ok(Math.abs(gap(board.play.foes[0], plaza) - APPEAR_DISTANCE) < 2);
  pursue(board, { ...plaza }, tired(board));
  assert.equal(pokeUntilDone(board).type, "completed");
});

test("逃げる道は切れ目のない輪で、どこを通っても、家、木、道ばたの物にめり込まない", () => {
  const obstacles = areas.flatMap((area) => area.obstacles);
  const reach = (p, o) => ("r" in o ? gap(p, o) - o.r
    : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));
  let before = pointOn(route, route.length);
  for (let at = 0; at < route.length; at += 0.25) {
    const p = pointOn(route, at);
    assert.ok(gap(p, before) < 0.6, `${at}`);
    before = p;
    const hit = obstacles.find((o) => reach(p, o) < BOSS_BODY);
    assert.ok(!hit, `${JSON.stringify(p)} ${JSON.stringify(hit)}`);
  }
});

test("最高速の車でも、キメラに重ならない。道に残った車は跳び越える", () => {
  const board = begin();
  const [foe] = board.play.foes;
  const me = { ...plaza };
  pursue(board, me, () => foe.state === "run");
  for (let t = 0; t < 8; t += DT) {
    pursue(board, me, () => false, DT, 0);
    assert.ok(foe.state !== "run" || gap(foe, me) > BOSS_BODY || foe.height > 1, `${gap(foe, me)}`);
  }
  const other = { x: foe.x, z: foe.z };
  for (let t = 0; t < 0.4; t += DT) board.update(DT, { x: foe.x + CHASE_REACH, z: foe.z, others: [other] });
  assert.ok(foe.height > 1);
});

test("追いかけっこの間、町の車は見えない所から引き上げ、終わると同じ台数が戻る", () => {
  const traffic = new Traffic(forest, 2);
  const cars = [...traffic.cars];
  const me = { x: 1000, z: 1000 };
  traffic.quiet = true;
  traffic.update(DT, [], me, [], undefined, () => true);
  assert.equal(traffic.cars.length, 2);
  traffic.update(DT, [], me);
  assert.equal(traffic.cars.length, 0);
  traffic.quiet = false;
  for (let i = 0; i < 5; i++) traffic.update(DT, [], me);
  assert.deepEqual(new Set(traffic.cars), new Set(cars));
});
