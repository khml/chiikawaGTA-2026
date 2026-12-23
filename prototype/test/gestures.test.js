import assert from "node:assert/strict";
import { test } from "node:test";
import { FRIEND_REPLIES, GESTURES, MIN_GAP, planReplies, postponeReply, REPLY_PATIENCE, stopsToReply } from "../src/gestures.ts";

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

/** 3人が、それぞれ stops 秒まで歩いているときに、返しを始めた時刻と終わる時刻。 */
function replyTimes(stops) {
  const acts = stops.map((_, i) => ({ at: 0.4 + i * MIN_GAP, until: 2.4 + i * MIN_GAP }));
  const started = [];
  const dt = 1 / 60;
  for (let time = 0; time < 12; time += dt) {
    acts.forEach((act, i) => {
      if (time < act.at || time >= act.until) return;
      const moving = time < stops[i];
      if (!postponeReply(act, { time, dt, moving, others: acts.filter((o) => o !== act) }) && !moving) started[i] ??= time;
    });
  }
  return { started, acts };
}

test("歩いて戻る途中の仲間も、着いてから同じ長さだけ返す", () => {
  const { started, acts } = replyTimes([0, 2.5, 3.5]);
  assert.ok(started[1] >= 2.5 && started[1] < 3 && started[2] >= 3.5 && started[2] < 4, `${started}`);
  acts.forEach((act, i) => assert.ok(act.until - started[i] > 1.9, `${i}`));
});

test("同時に着いた仲間も、一斉には返さない", () => {
  const { started } = replyTimes([3, 3, 3]);
  const sorted = [...started].sort((a, b) => a - b);
  assert.equal(sorted.length, 3);
  sorted.slice(1).forEach((at, i) => assert.ok(at - sorted[i] >= MIN_GAP - 0.02, `${started}`));
});

test("歩き続ける仲間を、いつまでも待たない", () => {
  const { started, acts } = replyTimes([0, 99, 0]);
  assert.equal(started[1], undefined);
  assert.ok(acts[1].until < REPLY_PATIENCE + 4);
});

test("道の上を歩き続ける仲間も、返すのをあきらめる前に、立ち止まって返す", () => {
  const act = { at: 1, until: 3 };
  const dt = 1 / 60;
  let started;
  for (let time = 0; time < 12 && started === undefined; time += dt) {
    const moving = !stopsToReply(act, time, false);
    if (time >= act.at && !postponeReply(act, { time, dt, moving, others: [] }) && !moving) started = time;
  }
  assert.ok(started > 1 && started < 1 + REPLY_PATIENCE, `${started}`);
  assert.ok(stopsToReply(act, started + 1, false), "返している間に歩き出さない");
});

test("空いた所にいる仲間は、返す時刻になると、すぐ立ち止まる", () => {
  assert.equal(stopsToReply({ at: 1, until: 3 }, 0.9, true), false);
  assert.equal(stopsToReply({ at: 1, until: 3 }, 1, true), true);
});
