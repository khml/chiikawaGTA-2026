import assert from "node:assert/strict";
import { test } from "node:test";
import { createAudio } from "../src/audio.ts";
import { SOUNDS } from "../src/sounds.ts";

/** 呼ばれた形だけを確かめる、音の機能の身代わり。 */
class FakeContext {
  state = "suspended";
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  resume() { this.state = "running"; }
  suspend() { this.state = "suspended"; }
  createBuffer() { return { getChannelData: () => new Float32Array(50) }; }
}
const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; } });
const node = () => ({ connect: (to) => to, start() {}, stop() {}, frequency: param(), gain: param(), pan: param() });
for (const name of ["DynamicsCompressor", "Gain", "BufferSource", "Oscillator", "BiquadFilter", "StereoPanner"]) {
  FakeContext.prototype[`create${name}`] = node;
}
const memory = (saved = {}) => ({ saved, getItem: (k) => saved[k] ?? null, setItem: (k, v) => (saved[k] = v) });
const names = (audio) => audio.log.map(({ name }) => name);

test("最初に触れるまでは鳴らず、触れたあとは、すべての音を鳴らせる", () => {
  const audio = createAudio({ Context: FakeContext });
  audio.play("tap");
  assert.deepEqual(names(audio), []);
  audio.start();
  Object.keys(SOUNDS).forEach((name) => audio.play(name));
  assert.deepEqual(names(audio), Object.keys(SOUNDS));
});

test("消している間は何も鳴らず、エンジンの音も消え、戻すとまた鳴る", () => {
  const audio = createAudio({ Context: FakeContext });
  audio.start();
  audio.engine(0.5);
  assert.ok(audio.engineLevel > 0);
  assert.equal(audio.toggle(), false);
  audio.play("coin");
  audio.engine(0.5);
  assert.deepEqual(names(audio), []);
  assert.equal(audio.engineLevel, 0);
  audio.toggle();
  audio.play("coin");
  assert.deepEqual(names(audio), ["coin"]);
});

test("雨の音は降り方に合わせて鳴り、音を消すと消える", () => {
  const audio = createAudio({ Context: FakeContext });
  audio.start();
  audio.rain(0.5);
  const half = audio.rainLevel;
  audio.rain(1);
  assert.ok(half > 0 && audio.rainLevel > half);
  audio.toggle();
  audio.rain(1);
  assert.equal(audio.rainLevel, 0);
});

test("川の音は近いほど大きく、離れると消え、音を消すと鳴らない", () => {
  const audio = createAudio({ Context: FakeContext });
  audio.start();
  audio.river(1);
  const close = audio.riverLevel;
  audio.river(0.3);
  assert.ok(audio.riverLevel > 0 && close > audio.riverLevel);
  audio.river(0);
  assert.equal(audio.riverLevel, 0);
  audio.toggle();
  audio.river(1);
  assert.equal(audio.riverLevel, 0);
});

test("音の入り切りは、開き直しても残る", () => {
  const storage = memory();
  createAudio({ Context: FakeContext, storage }).toggle();
  assert.equal(createAudio({ Context: FakeContext, storage }).on, false);
  assert.equal(createAudio({ Context: FakeContext, storage: memory() }).on, true);
});

test("保存が使えなくても、開いている間は選んだとおりになる", () => {
  const storage = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
  for (const audio of [createAudio({ Context: FakeContext, storage }), createAudio({ Context: FakeContext, storage: null })]) {
    assert.equal(audio.on, true);
    assert.equal(audio.toggle(), false);
    assert.equal(audio.on, false);
  }
});

test("ページが隠れている間は鳴らず、戻ると鳴る", () => {
  let hidden = false;
  const audio = createAudio({ Context: FakeContext, isHidden: () => hidden });
  audio.start();
  hidden = true;
  audio.showHidden();
  assert.equal(audio.state, "suspended");
  audio.play("tap");
  hidden = false;
  audio.showHidden();
  assert.equal(audio.state, "running");
  audio.play("coin");
  assert.deepEqual(names(audio), ["coin"]);
});

test("音の機能がない機器や、使うと失敗する機器でも、エラーを出さずに黙る", () => {
  class Broken { constructor() { throw new Error("音は使えません"); } }
  for (const Context of [undefined, Broken]) {
    const audio = createAudio({ Context });
    audio.start();
    audio.play("tap");
    audio.engine(1);
    audio.engine(null);
    audio.showHidden();
    audio.toggle();
    assert.equal(audio.state, "none");
    assert.deepEqual(names(audio), []);
  }
});

test("エンジンの音は、速いほど高くなり、降りると消える", () => {
  const audio = createAudio({ Context: FakeContext });
  audio.start();
  audio.engine(0.1);
  const slow = audio.enginePitch;
  audio.engine(1);
  assert.ok(audio.enginePitch > slow);
  audio.engine(null);
  assert.equal(audio.engineLevel, 0);
});

test("傷んだ車のエンジンは、時刻によって大きさが下がる", () => {
  let context;
  class Timed extends FakeContext { constructor() { super(); context = this; } }
  const audio = createAudio({ Context: Timed });
  audio.start();
  const levels = (rough) => [0, 0.1].map((time) => {
    context.currentTime = time;
    audio.engine(0.5, rough);
    return audio.engineLevel;
  });
  const [steady, same] = levels(false);
  assert.equal(steady, same);
  const [full, dropped] = levels(true);
  assert.equal(full, steady);
  assert.ok(dropped < full);
});

test("曲を流す口は、触れたあとだけ開き、音の機能がなければ開かず、音の時計もない", () => {
  const audio = createAudio({ Context: FakeContext });
  assert.equal(audio.open(), null);
  assert.equal(audio.time, null);
  audio.start();
  assert.ok(audio.open().out);
  assert.equal(audio.time, 0);
  const none = createAudio({});
  none.start();
  assert.equal(none.open(), null);
  assert.equal(none.time, null);
});

test("音を消して開いた画面でも、曲は消えたままになる", () => {
  let master;
  class Recording extends FakeContext {
    createGain() {
      const gain = node();
      master ??= gain;
      return gain;
    }
  }
  const audio = createAudio({ Context: Recording, storage: memory({ "chiikawa-town-sound": "off" }) });
  audio.start();
  assert.equal(master.gain.value, 0);
});
