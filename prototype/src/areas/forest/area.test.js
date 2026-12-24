import assert from "node:assert/strict";
import { test } from "node:test";
import { MissionBoard } from "../../missions.ts";
import { resolvePosition } from "../../movement.ts";
import { createWorld } from "../../world.ts";
import { meadow } from "../meadow/index.js";
import { FIND_RADIUS } from "./area.ts";
import { forest } from "./index.js";

const { areas: [, area], bounds } = createWorld([meadow, forest]);
const [seek] = area.missions;
const hidden = seek.stages[0].targets;

/** 入口から歩いて行ける所を、細かいます目でたどる。 */
function reachable(step = 0.3) {
  const start = area.nodes[area.entry];
  const seen = new Set(["0,0"]);
  const queue = [[0, 0]];
  const places = [];
  while (queue.length) {
    const [i, j] = queue.pop();
    places.push({ x: start.x + i * step, z: start.z + j * step });
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const p = { x: start.x + a * step, z: start.z + b * step };
      if (seen.has(`${a},${b}`) || Math.max(Math.abs(p.x - area.center.x), Math.abs(p.z - area.center.z)) > area.half) continue;
      const q = resolvePosition(p, area.obstacles, bounds);
      if (Math.hypot(q.x - p.x, q.z - p.z) > 0.01) continue;
      seen.add(`${a},${b}`);
      queue.push([a, b]);
    }
  }
  return places;
}

/** かくれんぼを始めた状態の依頼の板。 */
function playing() {
  const board = new MissionBoard(area.missions);
  board.update(0.1, { x: 999, z: 999 });
  board.update(0.1, seek.start);
  return board;
}

test("隠れている5人は、どの場所も入口から歩いて届き、隠れ場所は案内されない", () => {
  const places = reachable();
  assert.equal(hidden.length, 5);
  for (const spot of hidden) {
    assert.ok(spot.hidden);
    assert.ok(places.some((p) => Math.hypot(p.x - spot.x, p.z - spot.z) < 0.3), JSON.stringify(spot));
  }
});

test("隠れている場所は、互いにも開始地点からも離れていて、始めただけでは見つからない", () => {
  const spots = [seek.start, ...hidden];
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 10)));
});

test("近づくほど、手がかりが近さを強く伝える", () => {
  const board = playing();
  const [{ x, z }] = hidden;
  const hintAt = (distance) => {
    board.update(0.1, { x: x + distance, z });
    return board.text;
  };
  board.update(0.1, area.center);
  assert.match(board.text, /くすくす.*あと5人/);
  assert.match(hintAt(9), /近くにいる…/);
  assert.match(hintAt(3), /かなり近い！/);
});

test("車に乗ったままでは見つけられず、歩いて近づくと見つかる", () => {
  const board = playing();
  const [spot] = hidden;
  assert.equal(board.update(0.1, { ...spot, driving: true }), null);
  assert.equal(board.targets.length, 5);
  assert.match(board.text, /車を降りて/);
  assert.deepEqual(board.update(0.1, spot), { type: "progress", text: "みつけた！ あと4人" });
  assert.ok(!board.targets.includes(spot));
});

test("最後の1人を見つけると成功して、報酬がもらえる", () => {
  const board = playing();
  const events = hidden.map((spot) => board.update(0.1, { x: spot.x + FIND_RADIUS * 0.9, z: spot.z }));
  assert.equal(events.at(-1).type, "completed");
  assert.ok(board.money >= seek.reward);
});

test("2周目の短い制限時間でも、走って回れば探す時間が半分以上残る", () => {
  const rest = [...hidden];
  let here = seek.start;
  let length = 0;
  while (rest.length) {
    const away = (t) => Math.hypot(t.x - here.x, t.z - here.z);
    rest.sort((a, b) => away(a) - away(b));
    length += away(rest[0]);
    here = rest.shift();
  }
  // 走る速さは毎秒2.4m
  assert.ok(length / 2.4 < seek.seconds * 0.7 * 0.6, `${length.toFixed(0)}m`);
});
