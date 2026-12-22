import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { polyline } from "../../layout.js";
import { MissionBoard } from "../../missions.js";
import { createWorld } from "../../world.js";
import { meadow } from "../meadow/index.js";
import { flagRace, LAPS } from "./area.js";
import { festival } from "./index.js";
import { ferrisWheel } from "./view.js";

const { areas: [, area] } = createWorld([meadow, festival]);
const [race, balloons] = area.missions;
const flags = race.stages[0].targets;
const course = Array.from({ length: LAPS }, () => flags).flat();
const driving = ({ x, z }) => ({ x, z, driving: true });
const walking = ({ x, z }) => ({ x, z, driving: false });

/** 輪の道を、走る順につないだ1周ぶんの線。 */
const ring = polyline(["entry", "northwest", "north", "northeast", "southeast", "south", "southwest", "entry"]
  .flatMap((id, i, ids) => (i ? area.roadBetween(ids[i - 1], id).slice(1) : [area.nodes[id]])));

/** p にいちばん近い所の、輪の始まりからの道のり。 */
function along(p) {
  const gap = (q) => Math.hypot(q.x - p.x, q.z - p.z);
  const nearest = ring.points.reduce((best, q, i) => (gap(q) < gap(ring.points[best]) ? i : best), 0);
  return ring.lengths[nearest];
}

/** 開始地点から、すべての旗を順に道なりに回る距離。 */
function raceLength() {
  let at = along(race.start);
  let total = Math.hypot(race.start.x - ring.points[0].x, race.start.z - ring.points[0].z);
  for (const flag of course) {
    total += (along(flag) - at + ring.length) % ring.length;
    at = along(flag);
  }
  return total;
}

function started() {
  const board = new MissionBoard(area.missions);
  board.update(0.1, walking({ x: race.start.x - 5, z: race.start.z }));
  board.update(0.1, walking(race.start));
  return board;
}

test("車に乗っていないと、乗るように案内して、旗に触れても進まない", () => {
  const play = flagRace(flags);
  assert.equal(play.update(0.1, walking(flags[0])), null);
  assert.equal(play.text, "車に乗ろう");
  assert.equal(play.targets[0].x, flags[0].x);
});

test("旗は順番にしか取れない", () => {
  const play = flagRace(flags);
  for (const flag of flags.slice(1)) assert.equal(play.update(0.1, driving(flag)), null);
  assert.equal(play.update(0.1, driving(flags[0])).type, "progress");
  assert.equal(play.targets[0].x, flags[1].x);
});

test("案内するのは次の旗だけで、その次は地図に出さない", () => {
  const [now, next, ...rest] = flagRace(flags).targets;
  assert.ok(!now.hidden && next.hidden && !rest.length);
});

test("すべての周を回ると成功して、残り時間の分も報酬に足される", () => {
  const board = started();
  const events = course.map((flag) => board.update(0.1, driving(flag)));
  assert.ok(events.slice(0, -1).every((e) => e.type === "progress"));
  assert.equal(events.at(-1).type, "completed");
  assert.ok(board.money > race.reward);
});

test("最後の旗は、ゴールの形で示す", () => {
  const play = flagRace(flags);
  for (const flag of course.slice(0, -1)) play.update(0.1, driving(flag));
  assert.deepEqual(play.targets.map((t) => t.kind), ["festivalGoal"]);
});

test("旗の間を道なりに進むと、次の旗が先にあり、後戻りより近い", () => {
  flags.forEach((flag, i) => {
    const gap = (along(flags[(i + 1) % flags.length]) - along(flag) + ring.length) % ring.length;
    assert.ok(gap > 8 && gap < ring.length / 2, `旗${i} ${gap.toFixed(1)}m`);
  });
});

test("レースは、道なりに秒速2.5mのゆっくり運転でも、一番きつい制限時間に間に合う", () => {
  const board = new MissionBoard(area.missions);
  board.round = 20;
  const seconds = raceLength() / 2.5;
  assert.ok(seconds < board.seconds, `${seconds.toFixed(1)}秒 / ${board.seconds.toFixed(1)}秒`);
  assert.ok(seconds > 45, `周回が短すぎる ${seconds.toFixed(1)}秒`);
});

test("レース中に道をふさがれにくいよう、町を走る車は2台まで", () => {
  assert.ok(area.traffic <= 2);
});

test("風船あつめは、縮んだ制限時間でも歩いて間に合う", () => {
  let here = balloons.start;
  let distance = 0;
  for (const stage of balloons.stages) {
    const left = [...stage.targets];
    while (left.length) {
      const cost = (t) => Math.abs(t.x - here.x) + Math.abs(t.z - here.z);
      left.sort((a, b) => cost(a) - cost(b));
      distance += cost(left[0]);
      here = left.shift();
    }
  }
  assert.ok(distance / 1.5 < balloons.seconds * 0.7 * 0.9, `${(distance / 1.5).toFixed(1)}秒`);
});

test("観覧車が回っても、ゴンドラは水平のまま地面より上を通る", () => {
  const { wheel, cabins, turn } = ferrisWheel(new THREE.Group());
  const before = cabins[0].position.clone();
  for (let time = 0; time < 40; time += 1) {
    turn(time);
    for (const cabin of cabins) {
      assert.deepEqual(cabin.rotation.toArray().slice(0, 3), [0, 0, 0]);
      cabin.geometry.computeBoundingBox();
      assert.ok(cabin.position.y + cabin.geometry.boundingBox.min.y > 0.2, `${cabin.position.y}`);
    }
  }
  turn(10);
  assert.ok(wheel.rotation.x > 1 && cabins[0].position.distanceTo(before) > 3);
});

test("観覧車の電球は、輪と一緒に回る", () => {
  const { wheel } = ferrisWheel(new THREE.Group());
  assert.ok(wheel.children.some((child) => child.material.userData.glow));
});
