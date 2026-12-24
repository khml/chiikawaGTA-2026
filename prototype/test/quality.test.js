import assert from "node:assert/strict";
import { test } from "node:test";
import { Quality } from "../src/quality.ts";

/** 当てられた画質と、下げた知らせを残す機器。 */
function device() {
  const applied = [];
  const lowered = [];
  const quality = new Quality((level) => applied.push(level), 0, (level) => lowered.push(level));
  return { quality, applied, lowered };
}

/** 同じ速さのコマを、seconds 秒分続ける。 */
function play(fps, seconds, run = device()) {
  for (let i = 0; i < fps * seconds; i++) run.quality.frame(1 / fps);
  return run;
}

test("遅いコマが続くと、画質が下がり、影、光の効果、画素の倍率が外れる", () => {
  const { applied } = play(20, 60);
  const [first, last] = [applied[0], applied.at(-1)];
  assert.deepEqual([first.shadows, first.glow], [true, true]);
  assert.deepEqual([last.shadows, last.glow], [false, false]);
  assert.ok(last.pixelRatio < first.pixelRatio, `${first.pixelRatio}→${last.pixelRatio}`);
});

test("下げるときは1段ずつで、一度外した効果は戻らず、画素の倍率は増えない", () => {
  const { applied, lowered } = play(20, 60);
  assert.deepEqual(lowered, lowered.map((_, i) => i + 1));
  assert.equal(applied.length, lowered.length + 1);
  for (let i = 1; i < applied.length; i++) {
    const [before, after] = [applied[i - 1], applied[i]];
    assert.ok(after.pixelRatio <= before.pixelRatio && after.shadows <= before.shadows && after.glow <= before.glow, `${i}段目`);
  }
});

test("一時の引っかかりでは、画質を下げない", () => {
  const run = play(60, 4);
  for (let i = 0; i < 3; i++) run.quality.frame(0.2);
  play(60, 10, run);
  assert.equal(run.applied.length, 1);
});

for (const fps of [45, 60, 120]) {
  test(`1秒に${fps}回描けていれば、画質は下がらない`, () => {
    const { applied, lowered } = play(fps, 60);
    assert.equal(applied.length, 1);
    assert.deepEqual(lowered, []);
  });
}

test("一番下まで下がったあとは、遅いままでも、当て直さず知らせない", () => {
  const run = play(20, 60);
  const [applied, lowered] = [run.applied.length, run.lowered.length];
  play(10, 60, run);
  assert.equal(run.applied.length, applied);
  assert.equal(run.lowered.length, lowered);
});

test("一度下げた画質は、速くなっても上げ直さない", () => {
  const run = play(20, 3);
  const applied = run.applied.length;
  assert.ok(applied > 1);
  play(60, 30, run);
  assert.equal(run.applied.length, applied);
});
