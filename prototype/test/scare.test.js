import assert from "node:assert/strict";
import { test } from "node:test";
import { forest } from "../src/areas/forest/area.js";
import * as AREAS from "../src/areas/index.js";
import {
  BACK, CHASE_SPEED, HIDE_GAP, hideouts, inLight, NOTICE_SECONDS, patrols, SIGHT, SIGHT_HALF,
} from "../src/areas/forest/scare.js";
import { distanceToLine, HALF_SIZE, ROAD_WIDTH } from "../src/layout.js";
import { MissionBoard } from "../src/missions.ts";
import { createWorld } from "../src/world.js";
import { RUN_SPEED, WALK_SPEED } from "../src/character.js";

const DT = 1 / 30;
const scare = forest.missions.find(({ night }) => night);
const [spot] = scare.stages[0].targets;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 夜に開始の光へ入る。 */
function begin(wallet = { money: 100 }) {
  const board = new MissionBoard(forest.missions, wallet);
  board.setNight(true);
  board.update(DT, { x: scare.start.x + 10, z: scare.start.z });
  board.update(DT, scare.start);
  return board;
}

/** place にとどまって seconds 秒進め、出た知らせを返す。 */
function stay(board, place, seconds, driving = false) {
  const events = [];
  for (let t = 0; t < seconds && board.active; t += DT) {
    const event = board.update(DT, { x: place.x, z: place.z, driving });
    if (event) events.push(event);
    if (board.play?.returnTo) break;
  }
  return events;
}

/** 見回りを置き直して、明かりの向きと場所を決める。ほかの2体は遠くへ置く。 */
function only(board, at, heading) {
  const [guard, ...others] = board.play.guards;
  others.forEach((other, i) => Object.assign(other, { x: 100 + i * 20, z: 100, ends: [{ x: 100 + i * 20, z: 100 }, { x: 100 + i * 20, z: 101 }] }));
  Object.assign(guard, { ...at, heading, wait: 1e9, ends: [at, { x: at.x + Math.sin(heading), z: at.z + Math.cos(heading) }], goal: 1 });
  return guard;
}

/** 茂みから離れた広場に、+Zを向いた見回りを1体だけ置く。 */
const POST = { x: 40, z: 0 };
const ahead = (distance, angle = 0) => ({ x: POST.x + Math.sin(angle) * distance, z: POST.z + Math.cos(angle) * distance });

test("昼は肝だめしの光に入っても始まらず、夜は始まる", () => {
  const board = new MissionBoard(forest.missions);
  board.update(DT, scare.start);
  assert.equal(board.active, false);
  assert.equal(begin().mission, scare);
});

test("お宝を拾って出発点まで持ち帰ると成功し、報酬がもらえる", () => {
  const board = begin();
  board.play.guards.forEach((guard) => Object.assign(guard, { x: 100, z: 100, ends: [{ x: 100, z: 100 }, { x: 101, z: 100 }] }));
  stay(board, spot, 0.2);
  assert.equal(board.play.carrying, true);
  stay(board, { x: spot.x + 1, z: spot.z }, 0.1);
  board.play.guards.forEach((guard) => (guard.state = "patrol"));
  let at = { x: spot.x + 1, z: spot.z };
  let done;
  while (board.active) {
    const far = gap(at, scare.start);
    const step = Math.min(far, RUN_SPEED * DT);
    at = { x: at.x + ((scare.start.x - at.x) / far) * step, z: at.z + ((scare.start.z - at.z) / far) * step };
    done = board.update(DT, at);
  }
  assert.equal(done.type, "completed");
  assert.equal(board.money, 100 + scare.reward);
});

test("見つかるのは、見回りの前の明かりに入ったときだけ", () => {
  const guard = { ...POST, heading: 0 };
  assert.ok(inLight(guard, ahead(SIGHT - 0.1)));
  assert.ok(inLight(guard, ahead(2, SIGHT_HALF - 0.02)));
  assert.ok(!inLight(guard, ahead(SIGHT + 0.1)), "届かない先");
  assert.ok(!inLight(guard, ahead(2, SIGHT_HALF + 0.02)), "横");
  assert.ok(!inLight(guard, ahead(1, Math.PI)), "真後ろ");
});

test("明かりに入ると追いかけられ、すぐ後ろにいても明かりの外なら気づかれない", () => {
  const board = begin();
  const guard = only(board, POST, 0);
  stay(board, ahead(1, Math.PI), 3);
  assert.equal(guard.state, "patrol");
  const events = stay(board, ahead(3), 0.2);
  assert.equal(guard.state, "notice");
  assert.equal(events[0].text, "見回りに見つかった！");
});

test("茂みのそばで止まっていると、明かりの中でも見つからない", () => {
  const board = begin();
  const [bush] = hideouts;
  const beside = { x: bush.x + bush.r + HIDE_GAP - 0.1, z: bush.z };
  const guard = only(board, { x: beside.x, z: beside.z - 2 }, Math.PI);
  stay(board, beside, 0.2);
  assert.equal(board.play.hidden, true);
  guard.heading = 0;
  guard.ends[1] = { x: guard.x, z: guard.z + 1 };
  stay(board, beside, 3);
  assert.equal(guard.state, "patrol");
});

test("茂みのそばでも、動いている間は見つかる", () => {
  const board = begin();
  const [bush] = hideouts;
  const beside = { x: bush.x + bush.r, z: bush.z };
  const guard = only(board, { x: beside.x, z: beside.z - 2 }, 0);
  board.update(DT, beside);
  board.update(DT, { x: beside.x, z: beside.z + WALK_SPEED * DT });
  assert.equal(guard.state, "notice");
});

test("追われていても、茂みのそばで止まると、あきらめて道へ戻る", () => {
  const board = begin();
  const [bush] = hideouts;
  const beside = { x: bush.x, z: bush.z + 1 };
  const guard = only(board, { x: beside.x, z: beside.z - 3 }, 0);
  Object.assign(guard, { state: "chase", left: { x: guard.x, z: guard.z - 2 } });
  stay(board, beside, 0.3);
  assert.equal(guard.state, "back");
  stay(board, beside, 3);
  assert.equal(guard.state, "patrol");
});

test("走れば、追いかけてくる見回りを振り切れる", () => {
  assert.ok(CHASE_SPEED > WALK_SPEED && CHASE_SPEED < RUN_SPEED);
});

test("お宝を持って追いつかれると、落とした場所にお宝が残り、戻されて続けられる", () => {
  const wallet = { money: 100 };
  const board = begin(wallet);
  const guard = only(board, POST, Math.PI);
  const from = { x: POST.x, z: 14 };
  const { play } = board;
  board.update(DT, from);
  // 見回りの正面で試せるよう、お宝を足元へ移して拾う
  play.targets[0].x = from.x;
  play.targets[0].z = from.z;
  board.update(DT, from);
  assert.equal(play.carrying, true);
  guard.heading = 0;
  guard.ends[1] = { x: POST.x, z: 1 };
  let at = from;
  let event;
  while (!play.returnTo) {
    if (guard.state === "patrol" || guard.state === "back") at = { x: at.x, z: at.z - WALK_SPEED * DT };
    event = board.update(DT, at) ?? event;
  }
  assert.match(event.text, /お宝を落とした/);
  assert.equal(play.carrying, false);
  assert.ok(gap(play.targets[0], at) < 0.01, "お宝は落とした場所");
  assert.ok(gap(play.returnTo, at) >= BACK - 1, "少し手前へ戻る");
  assert.ok(gap(play.returnTo, from) < from.z - at.z, "歩いてきた側へ戻る");
  assert.equal(wallet.money, 100);
  assert.equal(board.active, true);
  const back = play.returnTo;
  play.returnTo = null;
  stay(board, back, NOTICE_SECONDS);
  assert.notEqual(guard.state, "chase");
});

test("車に乗っていると、お宝は拾えない", () => {
  const board = begin();
  stay(board, spot, 1, true);
  assert.equal(board.play.carrying, false);
});

test("お宝を持ったまま車に乗ると、乗った場所に置いていく", () => {
  const board = begin();
  stay(board, spot, 0.2);
  stay(board, { x: spot.x + 0.1, z: spot.z }, 0.2, true);
  assert.equal(board.play.carrying, false);
  assert.ok(gap(board.play.targets[0], spot) < 0.01);
});

test("お宝を持ったまま、離れた所の子に交代しても、お宝は運ばれない", () => {
  const board = begin();
  stay(board, spot, 0.2);
  stay(board, { x: scare.start.x - 1, z: scare.start.z }, 0.3);
  assert.equal(board.active, true);
  assert.equal(board.play.carrying, false);
  assert.ok(gap(board.play.targets[0], spot) < 0.01);
});

test("見回りは3体で、道の上を行き来する", () => {
  assert.equal(patrols.length, 3);
  const board = begin();
  for (let i = 0; i < 30 * 40; i++) {
    board.update(DT, scare.start);
    for (const guard of board.play.guards) {
      const off = Math.min(...forest.roads.map(({ points }) => distanceToLine(guard, points)));
      assert.ok(off < ROAD_WIDTH / 2, `${guard.x}, ${guard.z}`);
    }
  }
});

test("出発点は、どの見回りの明かりも届かない", () => {
  const board = begin();
  for (let i = 0; i < 30 * 60; i++) {
    board.update(DT, scare.start);
    assert.ok(board.play.guards.every((guard) => guard.state === "patrol"));
  }
});

test("世界の中へ移した森でも、見回り、茂み、入口は森の中にある", () => {
  const { areas } = createWorld(Object.values(AREAS));
  const moved = areas.find(({ id }) => id === "forest");
  const mission = moved.missions.find(({ night }) => night);
  const play = mission.stages[0].play(mission.stages[0].targets);
  const inside = (p) => Math.abs(p.x - moved.center.x) < HALF_SIZE && Math.abs(p.z - moved.center.z) < HALF_SIZE;
  assert.notEqual(moved.center.x, 0);
  assert.ok([...play.guards, ...play.hideouts, ...play.targets].every(inside));
  assert.ok(play.guards.every((guard) => moved.distanceToRoad(guard) < ROAD_WIDTH / 2));
  play.update(DT, mission.stages[0].targets[0]);
  play.update(DT, mission.stages[0].targets[0]);
  assert.ok(gap(play.targets[0], mission.start) < 0.01);
});
