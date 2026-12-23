import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { CAR_TYPES } from "../src/car-types.ts";
import { MissionBoard } from "../src/missions.ts";
import { MAX_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const meadow = createWorld(Object.values(AREAS)).areas.find((area) => area.id === "meadow");
const haul = meadow.missions.find(({ title }) => title === "おにぎりを2軒へ");
const [{ targets: [depot, first, second] }] = haul.stages;

function begin() {
  const board = new MissionBoard(meadow.missions);
  board.finished.set(haul.unlock.title, haul.unlock.times);
  const offer = board.offers.get("bookseller");
  offer.turn = offer.list.indexOf(haul);
  board.accept("bookseller");
  board.update(0.1, { x: 999, z: 999 });
  return board;
}
const visit = (board, spot, cargo) => board.update(0.1, { ...spot, driving: true, cargo });

test("荷物を2つ積める車は、1回の受け取りで2軒に届けて終える", () => {
  const board = begin();
  visit(board, depot, 2);
  assert.equal(board.play.carrying, 2);
  visit(board, first, 2);
  assert.equal(visit(board, second, 2).type, "completed");
});

test("荷物を1つしか積めない車や歩きでも、2回に分けて終えられる", () => {
  const board = begin();
  visit(board, depot, 1);
  assert.equal(board.play.carrying, 1);
  visit(board, first, 1);
  assert.equal(visit(board, second, 1), null);
  assert.deepEqual(board.targets, [depot]);
  visit(board, depot, 1);
  assert.equal(visit(board, second, 1).type, "completed");
});

test("荷物を2軒へ運ぶ依頼は、本を届けたあとに本屋さんが渡す", () => {
  const board = new MissionBoard(meadow.missions);
  assert.equal(board.questOf("bookseller").title, haul.unlock.title);
  assert.equal(begin().mission.title, haul.title);
});

test("いちばん遅い車で2回に分けて運んでも、制限時間の7割以内に終わる", () => {
  const speed = 4 * (Math.min(...Object.values(CAR_TYPES).map((type) => type.maxSpeed)) / MAX_SPEED);
  const route = [haul.start, depot, first, depot, second];
  const seconds = route.slice(1).reduce((sum, p, i) => sum + (Math.abs(p.x - route[i].x) + Math.abs(p.z - route[i].z)) / speed, 0);
  assert.ok(seconds < haul.seconds * 0.7, `${seconds.toFixed(1)}/${haul.seconds}`);
});
