import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { BAND, earningOf } from "../src/economy.ts";
import { fishingSpot } from "../src/fishing.ts";
import { MissionBoard } from "../src/missions.ts";
import { reasonOf } from "../src/notice-board.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { createWorld } from "../src/world.js";

const { areas, bounds } = createWorld(Object.values(AREAS));
const mountain = areas.find(({ id }) => id === "mountain");
const obstacles = areas.flatMap((area) => area.obstacles);
const NEW = ["頂上への荷物運び", "迷子の羊さがし", "花の種まき", "夜の星さがし"];
const missions = NEW.map((title) => mountain.missions.find((m) => m.title === title));
const byGrower = (board) => board.questOf("grower").title;

test("番人と花育ての依頼は、開始の光も目的地も、木や水に埋もれていない", () => {
  for (const { title, start, stages } of missions) {
    for (const spot of [start, ...stages.flatMap((s) => s.targets)]) {
      const free = resolvePosition(spot, obstacles, bounds, BODY_RADIUS);
      assert.ok(Math.hypot(free.x - spot.x, free.z - spot.z) < 1e-9, `${title} ${JSON.stringify(spot)}`);
    }
  }
});

test("番人と花育ての依頼は、1分あたりに稼げる額が決めた幅に収まる", () => {
  for (const mission of missions) {
    const { perMinute } = earningOf(mission);
    assert.ok(perMinute >= BAND.min && perMinute <= BAND.max, `${mission.title} ${perMinute}円/分`);
  }
});

test("星さがしは暗い間だけ受けられ、昼は花育てから種まきを受ける", () => {
  const board = new MissionBoard(mountain.missions);
  const star = missions[3];
  assert.equal(byGrower(board), "花の種まき");
  assert.match(reasonOf(board, star), /夜だけ/);
  board.setNight(true);
  assert.equal(byGrower(board), "夜の星さがし");
  assert.equal(reasonOf(board, star), null);
  board.setNight(false);
  assert.equal(byGrower(board), "花の種まき");
});

test("夜でも、掲示板で選べば種まきを受けられる", () => {
  const board = new MissionBoard(mountain.missions);
  board.setNight(true);
  board.choose(missions[2]);
  assert.equal(byGrower(board), "花の種まき");
});

test("山の池の岸からは、山の魚が釣れる", () => {
  const [pond] = mountain.ponds;
  for (const [x, z] of [[pond.x + pond.rx + 0.4, pond.z], [pond.x, pond.z + pond.rz + 0.4]]) {
    assert.equal(fishingSpot({ x, z }, areas)?.place, "tarn");
    const free = resolvePosition({ x, z }, obstacles, bounds, BODY_RADIUS);
    assert.ok(Math.hypot(free.x - x, free.z - z) < 1e-9);
  }
});

test("山の池の上は歩けず、池のある地面は平ら", () => {
  const [pond] = mountain.ponds;
  const free = resolvePosition(pond, obstacles, bounds, BODY_RADIUS);
  assert.ok(Math.hypot(free.x - pond.x, free.z - pond.z) > 1);
  for (let a = 0; a < Math.PI * 2; a += 0.2) {
    const [x, z] = [pond.x - mountain.center.x + Math.cos(a) * (pond.rx + 0.4), pond.z - mountain.center.z + Math.sin(a) * (pond.rz + 0.4)];
    assert.equal(mountain.heightAt(x, z), 0, `${x} ${z}`);
  }
});
