import assert from "node:assert/strict";
import { test } from "node:test";
import { MissionBoard } from "../../missions.js";
import { BODY_RADIUS, resolvePosition, square } from "../../movement.js";
import { HALF_SIZE } from "../../layout.js";
import { createWorld } from "../../world.js";
import { meadow } from "../meadow/index.js";
import { field as ground, spots } from "./area.js";
import { field } from "./index.js";
import { RANKS } from "../../notice-board.js";
import { CHAIN_SECONDS, GOLD_YEN, MIN_SPAWN_DISTANCE, PICK_RADIUS, WEED_COUNT, WEED_YEN, weeding } from "./weeding.js";

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const onFoot = ({ x, z }) => ({ x, z, driving: false });
const bonusOf = (play) => Number(play.text.match(/おまけ\+(\d+)/)[1]);

/** 一番近い草へ行って抜くことを times 回くり返す。 */
function pickNearest(play, times, dt = 1) {
  let at = { x: 0, z: 12 };
  return Array.from({ length: times }, () => {
    const [weed] = [...play.targets].sort((a, b) => gap(a, at) - gap(b, at));
    at = onFoot(weed);
    const event = play.update(dt, at);
    return { weed, at, event };
  });
}

test("草の生える場所は、すべて草むしり場の中にあり、入口から歩いて届く", () => {
  const { areas: [, area] } = createWorld([meadow, field]);
  const { local } = area;
  const step = 0.25;
  const open = (p) => gap(p, resolvePosition(p, local.obstacles, [square(HALF_SIZE)], BODY_RADIUS)) < 1e-6;
  const start = local.nodes.entry;
  const seen = new Set();
  const reached = [];
  const queue = [[Math.round(start.x / step), Math.round(start.z / step)]];
  while (queue.length) {
    const [i, k] = queue.pop();
    const p = { x: i * step, z: k * step };
    if (seen.has(`${i},${k}`) || !open(p)) continue;
    seen.add(`${i},${k}`);
    reached.push(p);
    queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  for (const spot of spots) {
    assert.ok(Math.abs(spot.x) < ground.halfX && Math.abs(spot.z) < ground.halfZ, JSON.stringify(spot));
    assert.ok(reached.some((p) => gap(p, spot) < PICK_RADIUS / 2), JSON.stringify(spot));
  }
});

test("草の生える場所は、抜く草を取り違えないように離れている", () => {
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => assert.ok(gap(a, b) > PICK_RADIUS * 2)));
});

test("抜くたびに本数が増え、今いる場所から離れた所に新しい草が生えて、いつも12本ある", () => {
  const play = weeding(spots);
  let at = { x: 0, z: 12 };
  for (let i = 0; i < 100; i++) {
    const before = [...play.targets];
    const [weed] = [...before].sort((a, b) => gap(a, at) - gap(b, at));
    at = onFoot(weed);
    play.update(1, at);
    const fresh = play.targets.filter((t) => !before.includes(t));
    assert.equal(fresh.length, 1);
    assert.ok(gap(fresh[0], at) >= MIN_SPAWN_DISTANCE);
    assert.equal(play.targets.length, WEED_COUNT);
    assert.equal(new Set(play.targets.map((t) => `${t.x},${t.z}`)).size, WEED_COUNT);
  }
  assert.match(play.text, /100\/8本/);
});

test("同じように遊ぶと、草は同じ順に生える", () => {
  const run = () => pickNearest(weeding(spots), 30).map(({ weed }) => weed);
  assert.deepEqual(run(), run());
});

test("金色の草はたまに生え、抜くと高い", () => {
  const play = weeding(spots);
  const picked = pickNearest(play, 60, CHAIN_SECONDS + 1);
  const golds = picked.filter(({ weed }) => weed.kind === "goldgrass").length;
  assert.ok(golds > 1 && golds < 15, `${golds}本`);
  assert.equal(bonusOf(play), 60 * WEED_YEN + golds * GOLD_YEN);
});

test("続けて素早く抜くと、おまけが増える", () => {
  const bonusAt = (dt) => {
    const play = weeding(spots);
    pickNearest(play, 8, dt);
    return bonusOf(play);
  };
  assert.ok(bonusAt(1) > bonusAt(CHAIN_SECONDS + 1));
});

test("車に乗ったままでは抜けない", () => {
  const play = weeding(spots);
  const [weed] = play.targets;
  assert.equal(play.update(1, { ...weed, driving: true }), null);
  assert.equal(play.targets[0], weed);
});

/** 検定を始めて picks 本抜き、終わらなければ時間切れまで待つ。 */
function sit(wallet, picks) {
  const [mission] = field.missions;
  const board = new MissionBoard([mission], wallet);
  board.update(0, onFoot({ x: 40, z: 40 }));
  board.update(0, onFoot(mission.start));
  const limit = board.timeLeft;
  let event;
  for (let i = 0; i < picks; i++) event = board.update(1, onFoot(board.targets[0]));
  return { limit, event: board.active ? board.update(limit, onFoot(mission.start)) : event };
}

test("級の本数を抜くと、時間内に合格して次の級になる", () => {
  const wallet = { money: 0, done: {}, rank: 0 };
  const { limit, event } = sit(wallet, RANKS[0].count);
  assert.equal(limit, RANKS[0].seconds);
  assert.equal(event.type, "completed");
  assert.match(event.note, /5級合格！祝い金100円/);
  assert.equal(wallet.rank, 1);
  assert.equal(sit(wallet, 0).limit, RANKS[1].seconds);
});

test("本数が足りずに時間が切れると不合格で、お金は減らず、同じ級をすぐ受け直せる", () => {
  const wallet = { money: 500, done: {}, rank: 0 };
  assert.equal(sit(wallet, RANKS[0].count - 1).event.type, "failed");
  assert.deepEqual(wallet, { money: 500, done: {}, rank: 0 });
  assert.equal(sit(wallet, RANKS[0].count).event.type, "completed");
});

test("受かった級をもう一度受けても、祝い金は入らない", () => {
  const first = { money: 0, done: {}, rank: 0 };
  const again = { money: 0, done: {}, rank: 1, exam: 0 };
  sit(first, RANKS[0].count);
  sit(again, RANKS[0].count);
  assert.equal(first.money - again.money, RANKS[0].cheer);
  assert.equal(again.rank, 1);
});

test("合格の報酬は、5級で貝ひろいと同じくらい、級が上がるほど増える", () => {
  const earned = RANKS.map((grade, i) => sit({ money: 0, rank: i }, grade.count).event.earned - grade.cheer);
  assert.ok(earned[0] >= 180 && earned[0] <= 320, `${earned[0]}円`);
  earned.slice(1).forEach((yen, i) => assert.ok(yen > earned[i], `${earned}`));
});
