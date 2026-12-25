import assert from "node:assert/strict";
import { test } from "node:test";
import { LEVELS, Quality } from "../src/quality.ts";

/** 当てられた画質と、下げた知らせを残す機器。 */
function device() {
  const applied = [];
  const lowered = [];
  const quality = new Quality((level) => applied.push(level), undefined, (settled) => lowered.push(settled));
  return { quality, applied, lowered };
}

/** 同じ速さのコマを、seconds 秒分続ける。steps は、1コマのうち町の計算にかかる秒数。 */
function play(fps, seconds, run = device(), steps = 0) {
  for (let i = 0; i < fps * seconds; i++) run.quality.frame(1 / fps, steps);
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
  assert.deepEqual(lowered.map(({ level }) => level), [1, 2, 3, 3]);
  assert.deepEqual(lowered.map(({ coarse }) => coarse), [false, false, false, true]);
  assert.equal(applied.length, 4);
  for (let i = 1; i < applied.length; i++) {
    const [before, after] = [applied[i - 1], applied[i]];
    assert.ok(after.pixelRatio <= before.pixelRatio && after.shadows <= before.shadows && after.glow <= before.glow, `${i}段目`);
  }
});

// 利用者のスマートフォンで測った値（docs/measurements.md の #bench=sharp）
test("草原・夜のように、光のにじみを外せば間に合う機器では、影と画素の細かさを残す", () => {
  // 先に、計算の刻みが粗くなる
  const run = play(38, 4.2, device(), 0.0045);
  play(47, 60, run, 0.0036);
  assert.deepEqual(run.applied.at(-1), { pixelRatio: 2, shadows: true, glow: false });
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

// 利用者のスマートフォンで測った、直す前の値（docs/measurements.md）
for (const [name, fps, steps] of [["草原・昼", 28, 0.0207], ["雨の日", 26, 0.0241]]) {
  test(`${name}のように町の計算だけが遅い機器では、刻みを粗くし、画素の細かさは下げない`, () => {
    const { quality, applied, lowered } = play(fps, 2.1, device(), steps);
    assert.equal(quality.coarse, true);
    assert.equal(applied.length, 1);
    assert.deepEqual(lowered, [{ level: 0, coarse: true }]);
  });
}

test("刻みを粗くしても計算の方が長い機器では、絵を粗くしない", () => {
  const { quality, applied } = play(25, 60, device(), 0.025);
  assert.equal(quality.coarse, true);
  assert.equal(applied.length, 1);
});

test("刻みを粗くしたあとも遅く、描く時間の方が長ければ、画質を下げる", () => {
  const run = play(28, 2.1, device(), 0.0207);
  play(35, 2.1, run, 0.006);
  assert.deepEqual([run.quality.level, run.quality.coarse], [1, true]);
});

test("描画が遅い機器では、刻みを変えずに画質から下げる", () => {
  const { quality } = play(20, 2.1, device(), 0.005);
  assert.deepEqual([quality.level, quality.coarse], [1, false]);
});

test("始めの姿へ戻すと、画質も刻みも元に戻る", () => {
  const { quality, applied } = play(20, 60);
  quality.restore({ level: 1, coarse: false });
  assert.deepEqual([quality.level, quality.coarse], [1, false]);
  assert.deepEqual(applied.at(-1), LEVELS[1]);
});
