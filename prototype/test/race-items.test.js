import test from "node:test";
import assert from "node:assert/strict";
import { COURSES, createCourse } from "../src/race/course.ts";
import { createKart } from "../src/race/drive.ts";
import { createItems, SHIELD_SECONDS, SLOW_SECONDS, stepItems } from "../src/race/items.ts";

const course = createCourse(COURSES[0]);
const STEP = 1 / 60;
const at = (s, side = 0) => createKart(course.at(s, side));
/** 出来事を集めながら、車を止めたまま時間を進める。 */
function run(items, karts, seconds, use = [], random = () => 0) {
  const events = [];
  for (let t = 0; t < seconds; t += STEP) {
    const next = stepItems(items, karts, t === 0 ? use : [], course, STEP, random);
    ({ items, karts } = next);
    events.push(...next.events);
  }
  return { items, karts, events };
}

test("包みを通ると道具を持ち、包みはしばらくして戻る", () => {
  const items = createItems(course, 1);
  const got = run(items, [createKart(items.parcels[1])], STEP);
  assert.equal(got.items.held[0], "acorn");
  assert.ok(got.items.parcels[1].wait > 0);
  assert.equal(run(got.items, [at(0)], 6).items.parcels[1].wait, 0);
});

test("持っている間は、次の包みを取っても入れ替わらない", () => {
  const items = createItems(course, 1);
  items.held[0] = "umbrella";
  assert.equal(run(items, [createKart(items.parcels[0])], STEP).items.held[0], "umbrella");
});

test("投げたどんぐりが前の車に当たると、少しの間遅くなる", () => {
  const items = createItems(course, 2);
  items.held[0] = "acorn";
  const { karts, events } = run(items, [at(10), at(22)], 0.6, [true]);
  assert.deepEqual(events.map(({ kind, racer }) => [kind, racer]), [["threw", 0], ["hit", 1]]);
  assert.equal(karts[1].slow, SLOW_SECONDS);
  assert.equal(karts[0].slow, 0);
});

test("かさを開いた車は、どんぐりを1回だけ防ぐ", () => {
  const items = createItems(course, 2);
  items.held = ["acorn", "umbrella"];
  const first = run(items, [at(10), at(22)], 0.6, [true, true]);
  assert.ok(first.events.some((event) => event.kind === "blocked" && event.racer === 1));
  assert.equal(first.karts[1].slow, 0);
  assert.equal(first.items.shield[1], 0);
  first.items.held[0] = "acorn";
  assert.equal(run(first.items, first.karts, 0.6, [true]).karts[1].slow, SLOW_SECONDS);
});

test("開いたかさは、時間がたつと閉じる", () => {
  const items = createItems(course, 1);
  items.held[0] = "umbrella";
  assert.equal(run(items, [at(10)], SHIELD_SECONDS + 1, [true]).items.shield[0], 0);
});
