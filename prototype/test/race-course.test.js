import test from "node:test";
import assert from "node:assert/strict";
import { COURSES, createCourse } from "../src/race/course.ts";

for (const def of COURSES) {
  const course = createCourse(def);
  test(`${def.name}は切れ目のない1周の道で、距離と横のずれが分かる`, () => {
    assert.ok(course.length > 250);
    for (let s = 0; s < course.length; s += 7) {
      const a = course.at(s), b = course.at(s + 0.5);
      assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 0.7, `${s}で飛んでいる`);
      for (const side of [-3, 0, 3]) {
        const p = course.at(s, side);
        const found = course.locate(p.x, p.z);
        const gap = Math.abs(found.s - s);
        assert.ok(Math.min(gap, course.length - gap) < 1.5);
        assert.ok(Math.abs(found.side - side) < 0.3);
      }
    }
  });
  test(`${def.name}の道は、自分自身と重ならない`, () => {
    for (let a = 0; a < course.length; a += 4) {
      for (let b = a + 40; b < course.length - 40 + a && b < course.length; b += 4) {
        const p = course.at(a), q = course.at(b);
        assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > course.half * 2, `${a}と${b}が重なる`);
      }
    }
  });
}

test("4コースは、道の形がそれぞれ違う", () => {
  assert.equal(COURSES.length, 4);
  assert.equal(new Set(COURSES.map((def) => JSON.stringify(def.points))).size, 4);
  const lengths = COURSES.map((def) => Math.round(createCourse(def).length / 10));
  assert.equal(new Set(lengths).size, 4);
});
