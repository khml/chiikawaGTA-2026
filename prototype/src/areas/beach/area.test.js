import assert from "node:assert/strict";
import { test } from "node:test";
import { findPath } from "../../../e2e/pilot.mjs";
import { MissionBoard } from "../../missions.ts";
import { resolvePosition } from "../../movement.ts";
import { CAR_RADIUS } from "../../vehicle.ts";
import { meadow } from "../meadow/index.js";
import { createWorld } from "../../world.js";
import { shoreAt } from "./area.ts";
import { beach } from "./index.js";
import { DIG_RADIUS, DIG_SECONDS, signalAt, treasureHunt } from "./treasure.ts";

const { areas: [, area], bounds } = createWorld([meadow, beach]);
const local = (x, z) => ({ x: x + area.center.x, z: z + area.center.z });

/** from から to へまっすぐ歩き続けて、止まった所。 */
function walk(from, to, radius) {
  let p = local(...from);
  const goal = local(...to);
  for (let i = 0; i < 2000; i++) {
    const d = Math.hypot(goal.x - p.x, goal.z - p.z);
    if (d < 0.05) break;
    p = resolvePosition({ x: p.x + ((goal.x - p.x) / d) * 0.05, z: p.z + ((goal.z - p.z) / d) * 0.05 }, area.obstacles, bounds, radius);
  }
  return { x: p.x - area.center.x, z: p.z - area.center.z };
}

test("泳げない車や住人は、波打ち際で止まる", () => {
  for (let x = -24; x <= 24; x += 0.5) {
    if (Math.abs(x - beach.pier.x) < 3) continue;
    const { z } = walk([x, 12], [x, 28]);
    assert.ok(z < shoreAt(x) + 1, `x=${x} z=${z}`);
  }
});

test("桟橋は先端まで行けて、泳げない車や住人は海へ落ちない", () => {
  const { x, to, half } = beach.pier;
  assert.ok(walk([x, 13], [x, to - 1]).z > to - 1.2);
  assert.ok(walk([x, to - 1.2], [x, to + 6]).z < to);
  for (const edge of [-1, 1]) assert.ok(Math.abs(walk([x, 21], [x + edge * 6, 21]).x - x) < half + 0.3);
});

test("橋は車で渡れる", () => {
  const { x, z } = beach.bridge;
  assert.ok(walk([x, z - 7], [x, z + 7], CAR_RADIUS).z > z + 6.8);
});

test("貝がらは、すべて砂浜にある", () => {
  for (const { x, z } of beach.missions[0].stages[0].targets) assert.ok(z > 6 && z < shoreAt(x) - 1, `${x},${z}`);
});

const night = area.missions.find((m) => m.night);
const spots = night.stages[0].targets;
const zones = [0, 1, 2].map((i) => spots.slice(i * (spots.length / 3), (i + 1) * (spots.length / 3)));
const picking = (n) => () => (n + 0.5) / zones[0].length;

/** 同じ場所で seconds 秒過ごし、起きた出来事を返す。 */
function stay(hunt, at, seconds, driving = false) {
  const events = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const event = hunt.update(0.1, { x: at.x, z: at.z, driving });
    if (event) events.push(event);
  }
  return events;
}

test("宝の候補は、どれも砂浜にあり、開始地点から歩いて行ける", () => {
  for (const spot of spots) {
    const { z } = spot;
    const x = spot.x - area.center.x;
    assert.ok(z - area.center.z > 6 && z - area.center.z < shoreAt(x) - 1.2, `${x}`);
    assert.ok(findPath({ bounds, obstacles: area.obstacles, lines: [] }, night.start, spot, "walk"), `${x}`);
  }
});

test("宝は西、中央、東に1つずつ埋まり、選ぶ乱数が同じなら同じ場所になる", () => {
  for (let n = 0; n < zones[0].length; n++) {
    assert.deepEqual(treasureHunt(spots, picking(n)).buried, zones.map((zone) => zone[n]));
  }
});

test("宝は、掘り出すまで画面に出さない", () => {
  const hunt = treasureHunt(spots, picking(0));
  assert.deepEqual(hunt.targets, []);
  stay(hunt, night.start, 3);
  assert.deepEqual(hunt.targets, []);
});

test("しんごうは、宝に近いほど強くなる", () => {
  assert.deepEqual([30, 12, 9, 5, 3, 1].map(signalAt), [0, 1, 2, 3, 4, 5]);
  const hunt = treasureHunt(spots, picking(0));
  const [treasure] = hunt.buried;
  stay(hunt, { x: treasure.x, z: treasure.z - 3 }, 0.2);
  assert.match(hunt.text, /しんごう ●●●●○/);
});

test("宝のそばで約1秒立ち止まると掘り出せ、掘り出した宝は残る", () => {
  const hunt = treasureHunt(spots, picking(1));
  const [first] = hunt.buried;
  const beside = { x: first.x + DIG_RADIUS - 0.2, z: first.z };
  assert.deepEqual(stay(hunt, beside, DIG_SECONDS - 0.1), []);
  assert.equal(stay(hunt, beside, 0.4)[0].type, "progress");
  assert.equal(hunt.buried.length, 2);
  stay(hunt, night.start, 1);
  assert.deepEqual(hunt.targets.map(({ x, z }) => [x, z]), [[first.x, first.z]]);
});

test("歩いて通り過ぎても、車で止まっても、掘り出せない", () => {
  const hunt = treasureHunt(spots, picking(2));
  const [treasure] = hunt.buried;
  for (let x = -3; x <= 3; x += 0.15) hunt.update(0.1, { x: treasure.x + x, z: treasure.z, driving: false });
  stay(hunt, treasure, 3, true);
  assert.equal(hunt.buried.length, 3);
  assert.match(hunt.text, /車を降りて/);
});

test("夜の宝探しは暗くなると案内され、3つ掘り出すと報酬がもらえて、ひと晩に1度で終わる", () => {
  const board = new MissionBoard(area.missions);
  assert.notEqual(board.mission.title, night.title);
  board.setNight(true);
  assert.equal(board.mission.title, night.title);
  board.update(0.1, local(0, 0));
  board.update(0.1, night.start);
  assert.ok(board.active);
  let last;
  for (const treasure of [...board.play.buried]) last = stay(board, treasure, DIG_SECONDS + 0.5).at(-1);
  assert.equal(last.type, "progress");
  [last] = stay(board, night.start, 2);
  assert.equal(last.type, "completed");
  assert.ok(board.money >= night.reward);
  assert.notEqual(board.mission.title, night.title);
});

test("3つ掘り出したあとに時間が切れても、失敗にならない", () => {
  const hunt = treasureHunt(spots, picking(3));
  assert.equal(hunt.timeUp(), null);
  for (const treasure of [...hunt.buried]) stay(hunt, treasure, DIG_SECONDS + 0.5);
  assert.deepEqual(hunt.timeUp(), { bonus: 0 });
});
