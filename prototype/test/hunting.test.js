import assert from "node:assert/strict";
import { test } from "node:test";
import { fight } from "../e2e/hunter.mjs";
import * as AREAS from "../src/areas/index.js";
import { field as plaza } from "../src/areas/field/area.ts";
import { FOE_COUNT, LIVES, POKE_REACH, SAFE_SECONDS } from "../src/areas/field/hunting.ts";
import { MissionBoard } from "../src/missions.ts";
import { Villagers } from "../src/villagers.ts";
import { createWorld } from "../src/world.js";

const DT = 1 / 30;
const { areas } = createWorld(Object.values(AREAS));
const field = areas.find(({ id }) => id === "field");
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const [center] = field.missions.find(({ from, stages }) => from === "explorer" && stages[0].play).stages[0].targets;
const beside = { x: center.x, z: center.z + plaza.halfZ + 3 };

/** 討伐を受けた所から始める。 */
function begin() {
  const board = new MissionBoard(field.missions, { money: 120 });
  board.accept("explorer");
  const event = board.update(DT, beside);
  assert.equal(event.title, "怖いやつの討伐");
  return board;
}

/** 何もせずに立ち、起きたことを until になるまで集める。 */
function stand(board, at, until = () => !board.active, limit = 200) {
  const { play } = board;
  const events = [];
  let seconds = 0;
  for (; !until(play) && seconds < limit; seconds += DT) {
    const event = board.update(DT, { ...at });
    if (event) events.push({ ...event, seconds });
  }
  return { events, seconds };
}

test("討伐は、近づいてつつくだけで、2分以内に1度もやり直さずに終えられ、報酬がもらえる", () => {
  const board = begin();
  const { event, seconds } = fight(board, beside);
  assert.equal(event.type, "completed");
  assert.equal(board.money, 120 + event.earned);
  assert.ok(event.earned >= 300);
  assert.ok(seconds > 15 && seconds < 120, `${seconds}秒`);
});

test("仲間を呼んでいると、仲間もつつき、1人のときより早く終わる", () => {
  const alone = fight(begin(), beside);
  const board = begin();
  const friends = [{ x: 0.8, z: 0.3 }, { x: -0.8, z: 0.3 }, { x: 0, z: 0.9 }];
  const helped = fight(board, beside, { friends });
  assert.equal(helped.event.type, "completed");
  assert.ok(helped.seconds < alone.seconds, `${helped.seconds} ${alone.seconds}`);
});

test("仲間に任せて立っているだけでは、終えられない", () => {
  const board = begin();
  const { events } = stand(board, { ...center, friends: [{ ...center }] });
  assert.equal(events.at(-1).type, "failed");
});

test("3回しりもちをつくと終わり、お金は減らず、すぐに同じ依頼を受け直せる", () => {
  const board = begin();
  const { events } = stand(board, center);
  assert.equal(events.filter(({ type }) => type === "progress").length, LIVES - 1);
  const end = events.at(-1);
  assert.deepEqual([end.type, end.from], ["failed", "explorer"]);
  assert.ok(end.text);
  assert.equal(board.money, 120);
  assert.ok(!board.active);
  board.accept("explorer");
  assert.equal(board.update(DT, beside).title, "怖いやつの討伐");
});

test("しりもちのあとは、立て直す時間があり、続けては当たらない", () => {
  const board = begin();
  const falls = stand(board, center).events.map(({ seconds }) => seconds);
  falls.slice(1).forEach((at, i) => assert.ok(at - falls[i] >= SAFE_SECONDS - DT, `${at - falls[i]}`));
});

test("鼻の長い相手は、合図をしてから鼻をのばし、合図の間に横へ動けば当たらない", () => {
  const board = begin();
  const { play } = board;
  const me = { ...center };
  stand(board, me, () => play.foes[0].state === "aim");
  const [foe] = play.foes;
  assert.ok(gap(foe, me) < POKE_REACH);
  const { seconds } = stand(board, me, () => foe.state === "strike");
  assert.ok(seconds >= 0.7, `合図は${seconds}秒`);
  const aside = { x: me.x + Math.cos(foe.heading) * 1.2, z: me.z - Math.sin(foe.heading) * 1.2 };
  assert.deepEqual(stand(board, aside, () => foe.state === "rest").events, []);
});

test("しましまの相手は、止まって縮んでから、跳ねて近づく", () => {
  const board = begin();
  const { play } = board;
  while (!play.foes.some(({ look }) => look === "stripes")) {
    play.foes.forEach((foe) => (foe.age = 0));
    play.foes = [];
    stand(board, beside, () => play.foes.length > 0);
  }
  const [foe] = play.foes;
  const from = gap(foe, beside);
  const start = { x: foe.x, z: foe.z };
  stand(board, beside, () => foe.state === "hop");
  assert.deepEqual({ x: foe.x, z: foe.z }, start);
  let highest = 0;
  stand(board, beside, () => { highest = Math.max(highest, foe.height); return foe.state === "ready"; });
  assert.ok(highest > 0.4 && gap(foe, beside) < from - 1);
});

test("つついた相手は、目を回してから逃げていき、倒れたまま残らない", () => {
  const board = begin();
  const [foe] = board.play.foes;
  const states = [];
  for (let t = 0; t < 30 && board.play.foes.includes(foe); t += DT) {
    board.play.action.use();
    board.update(DT, { x: foe.x, z: foe.z + 1.5 });
    if (states.at(-1) !== foe.state) states.push(foe.state);
  }
  assert.deepEqual(states.slice(-2), ["dizzy", "flee"]);
  assert.ok(!board.play.foes.includes(foe));
});

test("相手は、逃げるとき以外は広場から出ない", () => {
  const board = begin();
  const far = { x: center.x + 30, z: center.z };
  for (let t = 0; t < 60; t += DT) {
    board.update(DT, far);
    for (const foe of board.play.foes) {
      assert.ok(Math.abs(foe.x - center.x) <= plaza.halfX && Math.abs(foe.z - center.z) <= plaza.halfZ);
    }
  }
});

test("車に乗っている間は、相手が待ち、つつけない", () => {
  const board = begin();
  const [foe] = board.play.foes;
  const { x, z, hp } = foe;
  for (let t = 0; t < 10; t += DT) {
    board.update(DT, { x, z, driving: true });
    board.play.action.use();
  }
  assert.deepEqual([foe.x, foe.z, foe.hp], [x, z, hp]);
  assert.equal(board.play.short, "車を降りる");
});

test("討伐を受けていないとき、どのエリアにも相手はいない", () => {
  for (const area of areas) {
    const board = new MissionBoard(area.missions);
    for (let t = 0; t < 5; t += DT) board.update(DT, beside);
    assert.ok(!board.play?.foes, area.name);
  }
  const board = begin();
  assert.ok(board.play.foes.length);
  assert.equal(board.play.left, FOE_COUNT);
  board.cancel();
  assert.equal(board.play, null);
});

test("相手が出ると、散歩中の住人は離れた側へ逃げ、いなくなると散歩に戻る", () => {
  const { circuits } = field;
  const villagers = new Villagers(circuits, 6);
  const [foe] = begin().play.foes;
  const near = villagers.list.map((v) => gap(v, foe));
  for (let t = 0; t < 6; t += DT) villagers.update(DT, [], [], null, [foe]);
  const scared = villagers.list.filter((v) => v.scared);
  assert.ok(scared.length);
  scared.forEach((v) => {
    const farthest = Math.max(...v.circuit.points.map((p) => gap(p, foe)));
    const before = near[villagers.list.indexOf(v)];
    // ほかの住人が先にいる所までしか行けない
    assert.ok(gap(v, foe) > before + 0.5 || gap(v, foe) > farthest - 1.5, `${before} ${gap(v, foe)} ${farthest}`);
  });
  const { x, z } = scared[0];
  for (let t = 0; t < 3; t += DT) villagers.update(DT, [], [], null, []);
  assert.ok(!scared[0].scared && gap(scared[0], { x, z }) > 0.3);
});
