import assert from "node:assert/strict";
import { test } from "node:test";
import { Settling } from "../src/settling.ts";
import { Ticker } from "../src/ticks.ts";

/** 1秒に rate 回描く機器で、支度が until 秒まで残るときの、コマごとの配り方。 */
function run(rate, until, seconds) {
  const settling = new Settling();
  return Array.from({ length: rate * seconds }, (_, i) => ({ at: i / rate, ...settling.share(i / rate, i ? 1 / rate : 0, i / rate < until) }));
}

test("最初の2コマは支度をせず、始めの1秒は遅れた分をまとめて計算しない", () => {
  const frames = run(10, 5, 1);
  assert.deepEqual(frames.slice(0, 2).map(({ later, coarse }) => [later, coarse]), [[0, false], [0, false]]);
  assert.ok(frames.every(({ ticks }) => ticks === 2));
});

test("最初の1コマの描画が長くても、始めの1秒は描き終えてから数える", () => {
  const settling = new Settling();
  settling.share(0, 0, true);
  assert.equal(settling.past(3, 2), false);
  settling.share(3, 3, true);
  assert.equal(settling.share(3.5, 0.1, true).ticks, 2);
  assert.equal(settling.share(4.1, 0.1, true).ticks, 4);
});

test("支度が残る間と、そのあとの1秒は、1コマの刻みに上限があり、過ぎればなくなる", () => {
  for (const { at, ticks } of run(10, 5, 8)) {
    if (at > 1.2 && at < 5.8) assert.equal(ticks, 4, `${at}秒`);
    if (at > 6.1) assert.equal(ticks, Infinity, `${at}秒`);
  }
});

test("支度が残っていても、1秒に15回描ければ遊びの速さは変わらず、10回でも6割より速い", () => {
  const speed = (rate) => {
    const ticker = new Ticker();
    const frames = run(rate, 20, 11).filter(({ at }) => at > 1.2);
    return frames.reduce((sum, { ticks }) => sum + ticker.take(1 / rate, ticks), 0) / 60 / (frames.length / rate);
  };
  assert.ok(speed(15) > 0.99, `${speed(15)}`);
  assert.ok(speed(10) > 0.6, `${speed(10)}`);
});

test("支度と、遠く用の粗い形は、同じコマで行わず、どちらも進む", () => {
  const frames = run(20, 5, 8);
  assert.ok(frames.every(({ later, coarse }) => !(later && coarse)));
  const busy = frames.filter(({ at }) => at > 1.2 && at < 5);
  assert.ok(busy.filter(({ later }) => later).length > busy.length / 2);
  assert.ok(busy.some(({ coarse }) => coarse));
  assert.ok(frames.filter(({ at }) => at > 5.1).every(({ coarse, later }) => coarse && !later));
});

test("前のコマが遅いと、支度に使う時間を減らす", () => {
  const most = (rate) => Math.max(...run(rate, 5, 3).map(({ later }) => later));
  assert.ok(most(10) < most(60));
});
