// 貝もぐりと、小島の宝さがしの決まり。
import assert from "node:assert/strict";
import { test } from "node:test";
import { findPath } from "../../../e2e/pilot.mjs";
import { MissionBoard } from "../../missions.ts";
import { resolvePosition } from "../../movement.ts";
import { createSea, openWater } from "../../sea.ts";
import { CAR_RADIUS } from "../../vehicle.ts";
import { createWorld } from "../../world.ts";
import { meadow } from "../meadow/area.ts";
import { beach, digSpots, islet } from "./area.ts";
import { DIVE_REACH, DIVE_SECONDS, shellDiving } from "./diving.ts";
import { isletTreasure, MARK_RADIUS } from "./islet.ts";
import { DIG_SECONDS } from "./treasure.ts";

const world = createWorld([meadow, beach]);
const [, area] = world.areas;
const sea = createSea(world.areas);
const at = ({ x, z }) => ({ x: x + area.center.x, z: z + area.center.z });
const missionOf = (title) => area.missions.find((m) => m.title === title);
const diving = missionOf("貝もぐり");
const island = missionOf("小島の宝さがし");
const land = { bounds: world.bounds, obstacles: area.obstacles, lines: [] };
const water = { ...land, obstacles: openWater(area.obstacles, "swim") };

/** 同じ場所で seconds 秒過ごし、起きた出来事を返す。 */
function stay(play, spot, seconds, more = {}) {
  const events = [];
  for (let t = 0; t < seconds - 0.001; t += 0.1) {
    const event = play.update(0.1, { x: spot.x, z: spot.z, driving: false, ...more });
    if (event) events.push(event);
  }
  return events;
}

const isletPoints = [];
for (let x = -4; x <= 4; x += 0.5) {
  for (let z = -2.5; z <= 2.5; z += 0.5) {
    const p = resolvePosition(at({ x: islet.x + x, z: islet.z + z }), water.obstacles, world.bounds);
    if (sea.depthAt(p) === 0) isletPoints.push(p);
  }
}

test("泡の上でだけ「もぐる」が出て、押すまでは、もぐらない", () => {
  const [spot] = diving.stages[0].targets;
  const play = shellDiving(diving.stages[0].targets);
  stay(play, { x: spot.x, z: spot.z - DIVE_REACH - 0.2 }, 1);
  assert.equal(play.action, null);
  assert.deepEqual(stay(play, spot, 5), []);
  assert.equal(play.action.label, "もぐる");
  assert.equal(play.dive, 0);
});

test("もぐると、息切れせずに貝を1こ拾って浮かび上がり、泡が1つ消える", () => {
  const [spot] = diving.stages[0].targets;
  const play = shellDiving(diving.stages[0].targets);
  stay(play, spot, 0.1);
  play.action.use();
  assert.deepEqual(stay(play, spot, DIVE_SECONDS / 2), []);
  assert.ok(play.dive > 0.3 && play.dive < 0.7);
  play.action.use();
  assert.equal(stay(play, spot, DIVE_SECONDS / 2 + 0.2).length, 1);
  assert.equal(play.dive, 0);
  assert.equal(play.targets.length, 7);
});

test("もぐる途中で別のキャラに交代すると、貝は拾わず、泡は残る", () => {
  const [spot, other] = diving.stages[0].targets;
  const play = shellDiving(diving.stages[0].targets);
  stay(play, spot, 0.1);
  play.action.use();
  stay(play, spot, 0.5);
  assert.deepEqual(stay(play, { x: other.x, z: other.z + 40 }, DIVE_SECONDS), []);
  assert.equal(play.targets.length, 8);
  assert.equal(play.dive, 0);
});

test("貝を8こ集めると終わり、最後の1こへもぐったあとに時間が切れても成功になる", () => {
  for (const late of [false, true]) {
    const board = new MissionBoard([diving]);
    board.update(0.1, at({ x: 0, z: 0 }));
    board.update(0.1, diving.start);
    for (const spot of [...board.targets]) {
      const last = board.targets.length === 1;
      stay(board, spot, 0.1);
      board.play.action.use();
      if (last && late) board.timeLeft = 0.5;
      const [event] = stay(board, spot, DIVE_SECONDS + 0.2);
      assert.equal(event.type, last ? "completed" : "progress");
    }
    assert.ok(board.money >= diving.reward);
  }
});

test("もぐっていないときに時間が切れると、失敗になる", () => {
  assert.equal(shellDiving(diving.stages[0].targets).timeUp(), null);
});

test("泡は、どれも泳ぐ深さにあり、浜から泳いで行ける", () => {
  assert.equal(diving.stages[0].targets.length, 8);
  for (const spot of diving.stages[0].targets) {
    assert.ok(sea.isOffshore(spot));
    assert.ok(findPath(water, diving.start, spot, "walk"), JSON.stringify(spot));
  }
});

test("小島の宝の場所は、どれも陸の上にあり、浜から泳いで渡って歩いて行ける。車と住人は渡れない", () => {
  assert.equal(island.stages[0].targets.length, 3);
  for (const spot of island.stages[0].targets) {
    assert.equal(sea.depthAt(spot), 0);
    assert.ok(findPath(water, island.start, spot, "walk"), JSON.stringify(spot));
    for (const mode of ["walk", "drive"]) assert.equal(findPath(land, island.start, spot, mode), null);
    // 島の上の1点から、陸だけを通って行ける
    const dry = [{ x: islet.x, z: islet.z - 1 }].map(at)[0];
    for (const p of findPath(water, dry, spot, "walk")) assert.equal(sea.depthAt(p), 0, JSON.stringify(p));
  }
});

test("小島のどこからでも、浜へ泳いで戻れる", () => {
  assert.ok(isletPoints.length > 60);
  for (const p of isletPoints) assert.ok(findPath(water, p, island.start, "walk"), JSON.stringify(p));
});

test("地図の手がかりは、いちばん近くにある物を指す", () => {
  const names = { palm: "ヤシの木", rock: "岩", hibiscus: "赤い花" };
  const things = beach.plants.filter(({ x, z }) => Math.hypot((x - islet.x) / islet.rx, (z - islet.z) / islet.rz) < 1);
  for (const spot of digSpots) {
    const [near] = things.sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z));
    assert.equal(names[near.kind], spot.clue);
  }
});

test("宝は3か所のどれか1つで、選ぶ乱数で変わり、地図の文がその場所を教える", () => {
  const spots = island.stages[0].targets;
  const picked = [0, 0.4, 0.9].map((n) => isletTreasure(spots, () => n));
  assert.deepEqual(picked.map(({ treasure }) => treasure.x), spots.map(({ x }) => x));
  picked.forEach((play, i) => assert.ok(play.text.includes(`${spots[i].clue}のそば`)));
});

test("外れを掘っても続けられ、当たりを掘ると宝箱が見えてから終わる", () => {
  const board = new MissionBoard([island]);
  board.update(0.1, at({ x: 0, z: 0 }));
  board.update(0.1, island.start);
  assert.equal(board.timeLeft, Infinity);
  const { treasure } = board.play;
  const wrong = board.targets.find((t) => t !== treasure);
  assert.match(stay(board, wrong, DIG_SECONDS + 0.3)[0].text, /からっぽ/);
  assert.equal(board.targets.length, 2);
  assert.equal(stay(board, treasure, DIG_SECONDS + 0.3)[0].type, "progress");
  assert.deepEqual(board.targets.map(({ kind }) => kind), ["treasure"]);
  assert.equal(stay(board, treasure, 2)[0].type, "completed");
  assert.equal(board.money, island.reward);
});

test("印の上を通り過ぎるだけでは、掘らない", () => {
  const play = isletTreasure(island.stages[0].targets, () => 0);
  const { x, z } = play.treasure;
  for (let d = -MARK_RADIUS - 1; d <= MARK_RADIUS + 1; d += 0.09) play.update(0.1, { x: x + d, z, driving: false });
  assert.equal(play.targets.length, 3);
});

test("呼ばれていない仲間は、操作中のキャラと小島にいる間は残り、離れると浜の浅い所まで戻る", () => {
  const beachSide = at({ x: 11, z: 12 });
  for (const start of isletPoints) {
    assert.equal(sea.isLeftBehind(start, isletPoints[0]), false);
    let p = start;
    for (let i = 0; i < 600 && sea.isLeftBehind(p, beachSide); i++) {
      const way = sea.homeward(p);
      p = resolvePosition({ x: p.x + way.x * 0.1, z: p.z + way.z * 0.1 }, openWater(area.obstacles, "swim"), world.bounds);
    }
    assert.equal(sea.isLeftBehind(p, beachSide), false, JSON.stringify([start, p]));
    assert.ok(!sea.onIslet(p));
  }
});

test("自分の車の大きさでも、開始の光の上に止められる", () => {
  for (const { start } of [diving, island]) {
    for (const o of area.obstacles.filter((o) => "r" in o)) assert.ok(Math.hypot(o.x - start.x, o.z - start.z) - o.r > CAR_RADIUS);
  }
});
