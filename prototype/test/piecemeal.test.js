import assert from "node:assert/strict";
import { test } from "node:test";
import { inSteps, Later } from "../src/piecemeal.ts";

const build = (log, name, count) => (function* () {
  for (let i = 0; i < count; i++) {
    log.push(`${name}${i}`);
    yield;
  }
})();

test("少しずつ進められる関数は、ふつうに呼ぶと最後まで進んで答えを返す", () => {
  const sum = inSteps(function* (a, b) {
    yield;
    return a + b;
  });
  assert.equal(sum(1, 2), 3);
  const steps = sum.steps(1, 2);
  assert.deepEqual([steps.next(), steps.next()], [{ done: false, value: undefined }, { done: true, value: 3 }]);
});

test("時間が足りなくても1つは進み、足した順に終わる", () => {
  const later = new Later();
  const log = [];
  later.add(build(log, "a", 2));
  later.add(build(log, "b", 1));
  later.run(0);
  assert.deepEqual(log, ["a0"]);
  for (let i = 0; i < 4; i++) later.run(0);
  assert.deepEqual(log, ["a0", "a1", "b0"]);
  later.run(0);
  assert.equal(later.works.length, 0);
});

test("残りを一度に終えられる", () => {
  const later = new Later();
  const log = [];
  later.add(build(log, "a", 3));
  later.add(build(log, "b", 2));
  later.finish();
  assert.deepEqual([log.length, later.works.length], [5, 0]);
});
