import assert from "node:assert/strict";
import { test } from "node:test";
import { FRIEND_REPLIES, GESTURES, MIN_GAP, planReplies } from "../src/gestures.js";

const names = Object.keys(FRIEND_REPLIES);
// 乱数が偏っても、そろわないことを見る
const randoms = [() => 0, () => 0.999, () => 0.5];
const combos = names.map((leader) => names.filter((n) => n !== leader));

test("どの合図にも、仲間と住人の全員が返す", () => {
  for (const { id } of GESTURES) {
    const plans = planReplies(id, combos[0], ["a", "b", "c"]);
    assert.deepEqual(plans.map((p) => p.who).sort(), [...combos[0], "a", "b", "c"].sort());
    assert.ok(plans.every((p) => p.pose && p.word && p.seconds > 0));
  }
});

test("仲間と住人は、一人ずつ違う時刻に返しを始める", () => {
  for (const { id } of GESTURES) {
    for (const friends of combos) {
      for (const random of randoms) {
        const starts = planReplies(id, friends, [1, 2, 3, 4], random).map((p) => p.at);
        starts.slice(1).forEach((at, i) => assert.ok(at - starts[i] >= MIN_GAP - 1e-9, `${id} ${starts}`));
      }
    }
  }
});

test("同じ合図でも、返し方は性格ごとに違う", () => {
  for (const { id } of GESTURES) {
    const replies = names.map((n) => JSON.stringify(FRIEND_REPLIES[n][id]));
    assert.equal(new Set(replies).size, names.length, id);
  }
});
