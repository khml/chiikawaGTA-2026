import test from "node:test";
import assert from "node:assert/strict";
import { COURSES, createCourse } from "../src/race/course.ts";
import { createKart, stepKart } from "../src/race/drive.ts";
import { assist, easeSteer, VIEW_TURN, viewYaw } from "../src/race/feel.ts";

const STEP = 1 / 60;
const course = createCourse(COURSES[0]);

test("ハンドルを左右に切っても、視点の向きはほとんど変わらない", () => {
  let kart = { ...createKart(course.at(course.start)), speed: 15 };
  let yaw = kart.heading;
  let car = 0, view = 0;
  for (let i = 0; i < 90; i++) {
    kart = stepKart(kart, { steer: Math.floor(i / 30) % 2 ? -1 : 1 }, course, STEP);
    const next = viewYaw(yaw, kart, course, STEP);
    view = Math.max(view, Math.abs(next - course.at(course.start).heading));
    car = Math.max(car, Math.abs(kart.heading - course.at(course.start).heading));
    yaw = next;
  }
  assert.ok(car > 0.7, `${car}`);
  assert.ok(view < 0.1, `${view}`);
});

test("視点が回る速さには上限がある", () => {
  const kart = createKart(course.at(course.start));
  assert.ok(Math.abs(viewYaw(kart.heading + 3, kart, course, STEP) - kart.heading - 3) <= VIEW_TURN * STEP + 1e-9);
});

test("ハンドルは少しずつ切れ、切り返しはすぐ効く", () => {
  assert.ok(easeSteer(0, 1, STEP) < 0.1);
  assert.equal(easeSteer(0.98, 1, STEP), 1);
  assert.ok(easeSteer(1, -1, STEP) < 0);
});

for (const def of COURSES) {
  test(`${def.name}は、手を離していても道から外れずに1周できる`, () => {
    const track = createCourse(def);
    let kart = createKart(track.at(track.start));
    let off = 0, gone = 0, last = track.start;
    for (let i = 0; i < 60 * 60 && gone < track.length; i++) {
      kart = stepKart(kart, assist({ steer: 0 }, kart, track), track, STEP);
      const { s, side } = track.locate(kart.x, kart.z);
      if (Math.abs(side) > track.half) off++;
      gone += ((s - last + track.length * 1.5) % track.length) - track.length / 2;
      last = s;
    }
    assert.equal(off, 0);
    assert.ok(gone >= track.length);
  });
}

test("自分で切っている間は、手助けしない", () => {
  const kart = createKart(course.at(course.start, 4));
  assert.equal(assist({ steer: 0.4 }, kart, course).steer, 0.4);
});
