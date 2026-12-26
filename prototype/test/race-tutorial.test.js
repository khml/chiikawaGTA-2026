import test from "node:test";
import assert from "node:assert/strict";
import { LESSONS, itemsActive, lessonOf, startLessons, stepLessons } from "../src/race/tutorial.ts";

const idle = { steer: 0, drifting: false, level: 0, boost: 0, held: false };
const run = (progress, seen, seconds = 0.1) => {
  for (let t = 0; t < seconds; t += 1 / 60) progress = stepLessons(progress, { ...idle, ...seen }, 1 / 60);
  return progress;
};
/** 次の課題へ進んだ所で止める。 */
const once = (progress, seen) => stepLessons(progress, { ...idle, ...seen }, 1 / 60);

test("ハンドル、ドリフト、ダッシュ、包み、アイテムの順に進んで終わる", () => {
  let progress = startLessons();
  progress = run(progress, { steer: 1 }, 0.6);
  assert.equal(lessonOf(progress).id, "steer");
  progress = run(progress, { steer: -1 }, 0.41);
  assert.equal(lessonOf(progress).id, "drift");
  progress = once(progress, { drifting: true, level: 1 });
  progress = once(progress, { boost: 0.7 });
  assert.equal(lessonOf(progress).id, "parcel");
  progress = once(progress, { held: true });
  assert.equal(lessonOf(progress).id, "item");
  progress = once(progress, {});
  assert.equal(lessonOf(progress), null);
});

test("ハンドルの説明を長く読んでも、ダッシュを終えるまでは包みを拾わない", () => {
  let progress = run(startLessons(), {}, 10);
  assert.equal(itemsActive(progress), false);
  progress = run(run(progress, { steer: 1 }, 0.6), { steer: -1 }, 0.6);
  assert.equal(itemsActive(progress), false);
  progress = once(progress, { drifting: true, level: 1 });
  assert.equal(itemsActive(progress), false);
  progress = once(progress, { boost: 0.7 });
  assert.equal(lessonOf(progress).id, "parcel");
  assert.equal(itemsActive(progress), true);
  progress = once(progress, { held: true });
  assert.equal(itemsActive(progress), true);
});

test("ためる前にドリフトを離すと、ドリフトの課題へ戻る", () => {
  const progress = once({ index: 2, left: 1, right: 1 }, {});
  assert.equal(lessonOf(progress).id, "drift");
});

test("どの課題にも、キー用と指用の説明がある", () => {
  for (const lesson of LESSONS) assert.ok(lesson.keys && lesson.touch, lesson.id);
});
