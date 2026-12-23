import assert from "node:assert/strict";
import { test } from "node:test";
import { createMusic } from "../src/music.ts";

/** 鳴らし始める時刻を覚える、音の機能の身代わり。 */
function fakeAudio({ latency = 0 } = {}) {
  const starts = [];
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = () => ({ frequency: param, gain: param, connect: (to) => to, start: (at) => starts.push(at), stop() {} });
  const context = { currentTime: 10, outputLatency: latency, createOscillator: node, createGain: node };
  let closed = false;
  return { starts, context, get closed() { return closed; }, open: () => ({ context, out: { disconnect: () => (closed = true) } }) };
}
const notes = [0, 0.5, 3].map((at) => ({ part: "melody", at, seconds: 0.2, hertz: 440 }));

test("少し先の音まで、曲の時刻に合わせて予約する", () => {
  const audio = fakeAudio();
  const music = createMusic(audio, notes);
  music.schedule(0);
  assert.deepEqual(audio.starts, [10, 10.5]);
  audio.context.currentTime = 12.5;
  music.schedule(2.5);
  assert.deepEqual(audio.starts, [10, 10.5, 13]);
});

test("スピーカーの遅れの分だけ、早く鳴らす", () => {
  const audio = fakeAudio({ latency: 0.1 });
  createMusic(audio, notes).schedule(0);
  assert.deepEqual(audio.starts, [10, 10.4]);
});

test("鳴らせるようになる前に過ぎた音は、まとめて鳴らさない", () => {
  const audio = fakeAudio();
  let ready = false;
  const music = createMusic({ open: () => (ready ? audio.open() : null) }, notes);
  music.schedule(0);
  ready = true;
  music.schedule(2.5);
  assert.deepEqual(audio.starts, [10.5]);
});

test("止めると、予約した音も聞こえなくなる", () => {
  const audio = fakeAudio();
  const music = createMusic(audio, notes);
  music.schedule(0);
  music.stop();
  music.schedule(3);
  assert.ok(audio.closed);
  assert.equal(audio.starts.length, 2);
});
