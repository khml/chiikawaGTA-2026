import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { HAT_FROM, HAT_SECONDS, HAT_STUCK, LAMPS, riverMissions } from "../src/areas/village/errands.ts";
import { ashore, createBoat, mooring, stepBoat } from "../src/boat.ts";
import { BAND, earningOf } from "../src/economy.ts";
import { MissionBoard } from "../src/missions.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { gapToRiver, LANDINGS, nearestOnRiver, onRiver } from "../src/river.ts";
import { createWorld } from "../src/world.ts";

const { areas, bounds } = createWorld(Object.values(AREAS));
const village = areas.find(({ id }) => id === "village");
const obstacles = areas.flatMap((area) => area.obstacles);
const NEW = ["水車の歯車さがし", "粉ぶくろの川の便", "流された帽子", "夜の川の見回り", "畑のお手伝い"];
const missions = NEW.map((title) => village.missions.find((m) => m.title === title));
const [, delivery, hat, patrol] = missions;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DT = 1 / 30;
const nowhere = { x: 999, z: 999 };

function accept(mission) {
  const board = new MissionBoard(village.missions, { money: 500 });
  board.setNight(Boolean(mission.nightOnly));
  board.choose(mission);
  board.accept(mission.from);
  assert.equal(board.update(DT, nowhere).title, mission.title);
  return board;
}

/** 里の船着き場の舟を、目印へ向けてこぎ続ける。掛かった秒数と、最後の知らせを返す。 */
function row(board, limit) {
  const start = mooring(LANDINGS.find(({ id }) => id === "village"));
  const boat = createBoat(start, start.heading);
  for (let seconds = 0; seconds < limit; seconds += DT) {
    const goal = [...board.targets].sort((a, b) => gap(a, boat) - gap(b, boat))[0];
    const { along } = nearestOnRiver(boat);
    const end = nearestOnRiver(goal).along;
    const aim = Math.abs(end - along) < 9 ? goal : onRiver(along + Math.sign(end - along) * 7);
    const off = Math.atan2(aim.x - boat.x, aim.z - boat.z) - boat.heading;
    const turn = Math.atan2(Math.sin(off), Math.cos(off));
    stepBoat(boat, { push: Math.abs(turn) > 1.2 ? 0 : 1, steer: Math.max(-1, Math.min(1, turn * 3)) }, DT);
    const event = board.update(DT, { x: boat.x, z: boat.z, aboard: true });
    if (!board.active) return { seconds, event };
  }
  return { seconds: limit, event: null };
}

test("里の住人の依頼の、開始の光と歩く行き先は、木や水に埋もれていない", () => {
  for (const { title, start, stages } of missions) {
    for (const spot of [start, ...stages.flatMap((s) => s.targets)]) {
      const free = resolvePosition(spot, obstacles, bounds, BODY_RADIUS);
      assert.ok(gap(free, spot) < 1e-9, `${title} ${JSON.stringify(spot)}`);
    }
  }
});

test("里の住人の依頼は、1分あたりに稼げる額が決めた幅に収まる", () => {
  for (const mission of missions) {
    const { perMinute } = earningOf(mission);
    assert.ok(perMinute >= BAND.min && perMinute <= BAND.max, `${mission.title} ${perMinute}円/分`);
  }
});

test("流された帽子と夜の見回りは、里の船着き場から舟でこいで、時間の半分より早く終えられる", () => {
  for (const mission of [hat, patrol]) {
    const board = accept(mission);
    const { seconds, event } = row(board, mission.seconds);
    assert.equal(event?.type, "completed", mission.title);
    assert.equal(event.earned, mission.reward);
    assert.ok(seconds < mission.seconds / 2, `${mission.title} ${seconds.toFixed(1)}秒`);
  }
});

test("帽子は橋の手前の水の上で止まり、そこまで遅れて行っても取れる", () => {
  const board = accept(hat);
  for (let t = 0; t < HAT_SECONDS - 20; t += 1) board.update(1, nowhere);
  const [target] = board.targets;
  assert.ok(gap(target, onRiver(HAT_STUCK)) < 1e-9 && HAT_STUCK > HAT_FROM && gapToRiver(target) < -1);
  assert.equal(board.update(DT, { ...target, aboard: true }).type, "completed");
});

test("帽子と灯りは、舟に乗っていないと取れない。橋の上から触れても数えない", () => {
  for (const mission of [hat, patrol]) {
    const board = accept(mission);
    assert.equal(board.update(DT, { ...board.targets[0] }), null);
    assert.ok(board.active);
  }
});

test("灯りはどれも、舟で触れられる水の上にある", () => {
  for (const lamp of LAMPS) assert.ok(gapToRiver(lamp) < -1.5, JSON.stringify(lamp));
});

test("やめても、時間切れになっても、お金は減らず、同じ依頼を受け直せる", () => {
  for (const mission of missions) {
    const board = accept(mission);
    board.cancel();
    assert.equal(board.money, 500, mission.title);
    board.accept(mission.from);
    assert.equal(board.update(DT, nowhere).title, mission.title);
    if (!mission.seconds) continue;
    assert.equal(board.update(mission.seconds + 1, nowhere).type, "failed");
    assert.equal(board.money, 500);
  }
});

test("粉の届け先は、舟を降りた所のすぐそばで、降りた時点で届く", () => {
  const bridge = LANDINGS.find(({ id }) => id === "bridge");
  const [target] = delivery.stages[1].targets;
  for (const spot of ashore(bridge, 4, obstacles, bounds)) assert.ok(gap(spot, target) < delivery.stages[1].radius, JSON.stringify(spot));
});

test("見回りは暗い間だけ受けられ、昼の舟大工は帽子の依頼を渡す", () => {
  const board = new MissionBoard(village.missions);
  board.choose(patrol);
  assert.equal(board.questOf("shipwright").title, hat.title);
  board.setNight(true);
  assert.equal(board.questOf("shipwright").title, patrol.title);
});

test("川の無い町では、里の依頼は歩いて終わる歯車さがしと畑のお手伝いだけになる", () => {
  const places = [{ id: "village", center: village.center }, { id: "forest", center: { x: 0, z: 0 } }];
  assert.deepEqual(riverMissions(places).map(({ title }) => title), [NEW[0], NEW[4]]);
});
