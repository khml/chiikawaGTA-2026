import test from "node:test";
import assert from "node:assert/strict";
import { createCourse } from "../src/race/course.ts";
import { BOOST_SPEED, createKart, driftLevel, stepKart, TOP_SPEED } from "../src/race/drive.ts";

// 曲がらずに走り続けても道の上にいられる、大きな円のコース
const ring = createCourse({ id: "ring", name: "輪", half: 1000, start: 0, points: [[0, 500], [500, 0], [0, -500], [-500, 0]] });
const run = (kart, input, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) kart = stepKart(kart, input, ring, 1 / 60);
  return kart;
};
const rolling = () => run(createKart({ x: 0, z: 0, heading: 0 }), { steer: 0 }, 3);

test("アクセルを踏まなくても最高速まで加速する", () => {
  assert.equal(rolling().speed, TOP_SPEED);
});

test("ドリフトを長く保つほど段階が上がり、抜けると最高速を超えてから戻る", () => {
  const short = run(rolling(), { steer: 1, drift: true }, 0.9);
  const long = run(rolling(), { steer: 1, drift: true }, 1.8);
  assert.equal(driftLevel(short.charge), 1);
  assert.equal(driftLevel(long.charge), 2);
  const after = run(long, { steer: 0 }, 0.5);
  assert.ok(after.speed > TOP_SPEED * 1.2 && after.speed <= BOOST_SPEED);
  assert.equal(run(after, { steer: 0 }, 3).speed, TOP_SPEED);
});

test("短すぎるドリフトでは加速しない", () => {
  const kart = run(run(rolling(), { steer: 1, drift: true }, 0.3), { steer: 0 }, 0.1);
  assert.equal(kart.boost, 0);
});

test("左へ切ると左へ曲がり、ドリフト中は外へ切っても向きが変わらない", () => {
  assert.ok(run(rolling(), { steer: 1 }, 0.5).heading > 0);
  const drifting = run(rolling(), { steer: -1, drift: true }, 0.5);
  assert.ok(run(drifting, { steer: 1, drift: true }, 0.5).heading < drifting.heading);
});

test("道の外では遅くなる", () => {
  const narrow = createCourse({ id: "n", name: "細い", half: 3, start: 0, points: [[0, 500], [500, 0], [0, -500], [-500, 0]] });
  const at = narrow.at(0, 6);
  let kart = createKart(at);
  for (let t = 0; t < 3; t += 1 / 60) kart = stepKart(kart, { steer: 0 }, narrow, 1 / 60);
  assert.ok(kart.speed < TOP_SPEED * 0.7);
});

test("ジャンプ台を越えると跳び、着地してそのまま走り続ける", () => {
  const course = createCourse({ id: "j", name: "台", half: 1000, start: 0, jumps: [60], points: [[0, 500], [500, 0], [0, -500], [-500, 0]] });
  let kart = createKart(course.at(20));
  let highest = 0;
  for (let i = 0; i < 360; i++) {
    kart = stepKart(kart, { steer: 0 }, course, 1 / 60);
    highest = Math.max(highest, kart.y);
  }
  assert.ok(highest > 0.8);
  assert.equal(kart.y, 0);
  assert.equal(kart.speed, TOP_SPEED);
});

test("道の端に切ったまま当たっても、張り付かずに走り続ける", () => {
  const narrow = createCourse({ id: "w", name: "壁", half: 3, start: 0, points: [[0, 500], [500, 0], [0, -500], [-500, 0]] });
  let kart = createKart(narrow.at(0));
  for (let t = 0; t < 8; t += 1 / 60) kart = stepKart(kart, { steer: t > 2 ? 0.5 : 0 }, narrow, 1 / 60);
  assert.ok(kart.speed > 6, `${kart.speed}`);
});
