import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld } from "../src/world.ts";
import { meadow as area } from "../src/areas/meadow/index.js";
import { MissionBoard } from "../src/missions.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { CAR_RADIUS } from "../src/vehicle.ts";

const { areas: [meadow] } = createWorld([area]);
const { missions: MISSIONS, obstacles } = meadow;

const away = { x: 500, z: 500, driving: false };
const at = (p, driving = false) => ({ ...p, driving });

function started(index = 0) {
  const board = new MissionBoard(MISSIONS);
  board.index = index;
  board.update(0.1, away);
  assert.equal(board.update(0.1, at(board.mission.start)).type, "started");
  return board;
}

test("開始地点に入るとミッションが始まる", () => {
  const board = started();
  assert.ok(board.active);
  assert.equal(board.timeLeft, MISSIONS[0].seconds);
});

test("受け取って届けると、残り時間に応じた報酬がもらえて次の依頼へ進む", () => {
  const board = started();
  const [pickup, delivery] = MISSIONS[0].stages;
  assert.equal(board.update(1, at(delivery.targets[0])), null, "受け取る前に届け先へ行っても進まない");
  assert.equal(board.update(1, at(pickup.targets[0], true)).type, "stage");
  const result = board.update(1, at(delivery.targets[0], true));
  assert.equal(result.type, "completed");
  assert.equal(result.earned, 100 + 57 * 2);
  assert.equal(board.money, result.earned);
  assert.equal(board.mission.title, MISSIONS[1].title);
});

test("複数の届け先は、どの順番でもよい", () => {
  const board = started(1);
  const targets = MISSIONS[1].stages[0].targets;
  assert.deepEqual(board.update(1, at(targets[2])), { type: "progress", left: 2 });
  assert.deepEqual(board.update(1, at(targets[0])), { type: "progress", left: 1 });
  assert.equal(board.update(1, at(targets[1])).type, "completed");
});

test("草むしりは車に乗ったままではできない", () => {
  const board = started(2);
  const [weed] = MISSIONS[2].stages[0].targets;
  assert.equal(board.update(0.1, at(weed, true)), null);
  assert.equal(board.update(0.1, at(weed)).type, "progress");
});

test("時間切れで失敗し、開始地点を離れてから戻ると再挑戦できる", () => {
  const board = started();
  const { start } = MISSIONS[0];
  assert.equal(board.update(999, at(start)).type, "failed");
  assert.equal(board.money, 0);
  assert.equal(board.update(0.1, at(start)), null);
  board.update(0.1, away);
  assert.equal(board.update(0.1, at(start)).type, "started");
});

test("2周目は制限時間が短くなる", () => {
  const board = new MissionBoard(MISSIONS);
  const first = board.seconds;
  board.round = 1;
  assert.ok(board.seconds < first);
});

test("目的地はすべて、障害物に邪魔されず行ける場所にある", () => {
  for (const { title, start, stages } of MISSIONS) {
    const spots = [{ ...start, radius: CAR_RADIUS }, ...stages.flatMap((s) =>
      s.targets.map((t) => ({ ...t, radius: s.onFoot ? BODY_RADIUS : CAR_RADIUS })))];
    for (const spot of spots) {
      const p = resolvePosition(spot, obstacles, meadow.half, spot.radius);
      assert.ok(Math.hypot(p.x - spot.x, p.z - spot.z) < 1e-9, `${title} (${spot.x}, ${spot.z})`);
    }
  }
});

test("一番きつい制限時間でも、道なりに回って間に合う", () => {
  for (const mission of MISSIONS) {
    let here = mission.start;
    let seconds = 0;
    for (const stage of mission.stages) {
      const left = [...stage.targets];
      // 遊びのある依頼は、書いた順に折り返して回る
      while (left.length) {
        const cost = (t) => Math.abs(t.x - here.x) + Math.abs(t.z - here.z);
        if (!stage.play) left.sort((a, b) => cost(a) - cost(b));
        // 車は乗り降りと曲がり角、徒歩は方向転換を見込んだ控えめな平均の速さ
        seconds += cost(left[0]) / (stage.onFoot ? 1.5 : 4);
        here = left.shift();
      }
    }
    assert.ok(seconds < mission.seconds * 0.7, `${mission.title}: ${seconds.toFixed(1)}秒`);
  }
});

test("エリア固有の遊びを、依頼に差し込める", () => {
  let steps = 0;
  const play = (targets) => ({
    targets, text: "あと少し",
    update: () => (++steps < 3 ? { type: "progress", text: `${steps}回` } : { type: "done", bonus: 30 }),
  });
  const mission = { title: "ためし", start: { x: 0, z: 0 }, seconds: 10, reward: 100, stages: [{ targets: [{ x: 1, z: 1 }], play }] };
  const board = new MissionBoard([mission]);
  board.update(0, away);
  board.update(0, at(mission.start));
  assert.equal(board.text, "あと少し");
  assert.deepEqual(board.targets, [{ x: 1, z: 1 }]);
  assert.deepEqual(board.update(0, away), { type: "progress", text: "1回" });
  board.update(0, away);
  assert.equal(board.update(0, away).earned, 100 + 10 * 2 + 30);
  assert.equal(board.active, false);
});

test("時間いっぱい遊ぶ依頼は、時間切れで成果に応じた報酬がもらえる", () => {
  const play = (targets) => ({ targets, update: () => null, timeUp: () => ({ bonus: 80 }) });
  const mission = { title: "ためし", start: { x: 0, z: 0 }, seconds: 10, reward: 0, stages: [{ targets: [], play }] };
  const board = new MissionBoard([mission]);
  board.update(0, away);
  board.update(0, at(mission.start));
  const result = board.update(11, away);
  assert.equal(result.type, "completed");
  assert.equal(result.earned, 80);
});

test("別のエリアの依頼でかせいでも、お金は同じお財布に入る", () => {
  const wallet = { money: 50 };
  const [a, b] = [new MissionBoard(MISSIONS, wallet), new MissionBoard(MISSIONS, wallet)];
  a.money += 100;
  assert.equal(b.money, 150);
});

const spot = { x: 0, z: 0 };
const sample = (title, extra) => ({ title, start: spot, seconds: 10, reward: 10, stages: [{ targets: [{ x: 9, z: 9 }] }], ...extra });

test("夜だけの依頼は、暗くなると先に案内され、朝になると引っこむ", () => {
  const board = new MissionBoard([sample("昼"), sample("夜", { night: true })]);
  assert.equal(board.mission.title, "昼");
  board.setNight(true);
  assert.equal(board.mission.title, "夜");
  board.setNight(false);
  assert.equal(board.mission.title, "昼");
});

test("夜だけの依頼を終えると、その夜は昼の依頼に戻り、順番も進まない", () => {
  const board = new MissionBoard([sample("昼"), sample("昼2"), sample("夜", { night: true })]);
  board.setNight(true);
  board.update(0, away);
  board.update(0, spot);
  assert.equal(board.update(0, { x: 9, z: 9 }).type, "completed");
  assert.equal(board.mission.title, "昼");
  board.setNight(false);
  board.setNight(true);
  assert.equal(board.mission.title, "夜");
});

test("受けている依頼は、途中で夜や朝になっても続く", () => {
  const board = new MissionBoard([sample("昼"), sample("夜", { night: true })]);
  board.update(0, away);
  board.update(0, spot);
  board.setNight(true);
  assert.ok(board.active);
  assert.equal(board.mission.title, "昼");
});

test("乗り物に乗せてもらっている間は、始まりの光を通っても依頼が始まらない", () => {
  const board = new MissionBoard(MISSIONS);
  board.update(0.1, away);
  assert.equal(board.update(0.1, { ...at(board.mission.start), aboard: true }), null);
  assert.ok(!board.active);
});

test("乗り物に乗せてもらっている間は、歩きの印も車の印も取れず、残り時間は減る", () => {
  for (const [index, mission] of MISSIONS.entries()) {
    const [stage] = mission.stages;
    if (mission.from || mission.night || stage.play) continue;
    const board = started(index);
    const left = board.remaining.length;
    for (const target of stage.targets) assert.equal(board.update(1, { ...at(target), aboard: true }), null, mission.title);
    assert.equal(board.remaining.length, left, mission.title);
    assert.ok(board.timeLeft < mission.seconds, mission.title);
    assert.notEqual(board.update(1, at(stage.targets[0])), null, mission.title);
  }
});
