import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { createLoopPlayer } from "../src/loop-music.ts";
import { SOUNDS } from "../src/sounds.ts";
import { createChooser, HOLD } from "../src/town-choice.ts";
import { SCALES, SONGS, TUNES } from "../src/town-tunes.ts";

const midi = (hertz) => 69 + 12 * Math.log2(hertz / 440);
const melodyOf = (tune) => tune.notes.filter(({ part }) => part === "melody");

test("すべてのエリアに、昼と夜の曲がある", () => {
  const expected = Object.values(AREAS).flatMap(({ id }) => [`${id}-day`, `${id}-night`]);
  assert.deepEqual(Object.keys(TUNES).sort(), expected.sort());
});

test("どの曲も16〜32小節で、旋律、低音、和音、拍を持つ", () => {
  for (const [area, { bars, chords, slots, beat }] of Object.entries(SONGS)) {
    assert.ok(bars.length >= 16 && bars.length <= 32, area);
    assert.equal(chords.length, bars.length, area);
    assert.ok(bars.every((bar) => bar.length === slots), area);
    assert.equal(beat.length, slots, area);
  }
  for (const [name, { notes }] of Object.entries(TUNES)) {
    assert.deepEqual([...new Set(notes.map(({ part }) => part))].sort(), ["bass", "beat", "chord", "melody"], name);
  }
});

test("エリアごとに、調、速さ、拍子、旋律の音色の組み合わせが違う", () => {
  for (const key of [({ mode, tonic }) => `${mode}${tonic}`, ({ bpm, slots }) => `${bpm}/${slots}`, ({ voices }) => voices.melody]) {
    assert.equal(new Set(Object.values(SONGS).map(key)).size, Object.keys(SONGS).length);
  }
});

test("すべての音が、その曲の調に合う", () => {
  for (const [name, tune] of Object.entries(TUNES)) {
    const { mode, tonic } = SONGS[tune.song];
    for (const { hertz } of tune.notes) {
      const step = midi(hertz) - tonic;
      assert.ok(Math.abs(step - Math.round(step)) < 1e-6 && SCALES[mode].includes(((Math.round(step) % 12) + 12) % 12), `${name} ${hertz}`);
    }
  }
});

test("旋律は、曲のつなぎ目を含めて、長6度より大きく跳ばない", () => {
  for (const [name, tune] of Object.entries(TUNES)) {
    const melody = melodyOf(tune);
    melody.forEach((note, i) => {
      const next = melody[(i + 1) % melody.length];
      const leap = Math.abs(midi(next.hertz) - midi(note.hertz));
      assert.ok(leap < 9.01, `${name} ${i}番目の音から${leap.toFixed(1)}半音`);
    });
  }
});

test("曲のつなぎ目でも、途中でも、何も鳴らない間は1拍（8分音符2つ）より長くならない", () => {
  for (const [name, { notes, seconds, bar, song }] of Object.entries(TUNES)) {
    const beat = (bar / SONGS[song].slots) * 2;
    let covered = 0;
    for (const { at, seconds: length } of [...notes, { ...notes[0], at: notes[0].at + seconds }]) {
      assert.ok(at - covered <= beat + 1e-6, `${name} ${covered.toFixed(2)}秒から空く`);
      covered = Math.max(covered, at + length);
    }
    assert.ok(notes.every(({ at, seconds: length }) => at >= 0 && at + length <= seconds + 1e-6), name);
  }
});

test("夜の曲は、同じ旋律を、昼よりゆっくり静かに鳴らす", () => {
  for (const area of Object.keys(SONGS)) {
    const [day, night] = [TUNES[`${area}-day`], TUNES[`${area}-night`]];
    assert.deepEqual(melodyOf(night).map(({ hertz }) => hertz), melodyOf(day).map(({ hertz }) => hertz));
    assert.ok(night.seconds > day.seconds * 1.2, area);
    // 同じ振幅でも、波の形で聞こえる強さが違う
    const power = { square: 1, sine: 1 / 2, triangle: 1 / 3, sawtooth: 1 / 3 };
    const energy = ({ notes, seconds }) =>
      notes.reduce((sum, n) => sum + power[n.wave] * n.volume ** 2 * n.sustain * n.seconds, 0) / seconds;
    assert.ok(energy(night) < energy(day), area);
  }
});

test("曲は効果音より小さい。1つの音はどの効果音よりも小さく、重なっても大きな効果音を超えない", () => {
  const quietest = Math.min(...Object.values(SOUNDS).map(({ volume }) => volume));
  for (const [name, { notes }] of Object.entries(TUNES)) {
    for (const { at, volume } of notes) {
      assert.ok(volume < quietest, name);
      const together = notes.filter((n) => n.at <= at && at < n.at + n.seconds - 1e-6).reduce((sum, n) => sum + n.volume, 0);
      assert.ok(together <= 0.2, `${name} ${at.toFixed(2)}秒で${together.toFixed(3)}`);
    }
  }
});

const town = { area: "meadow", night: 0 };
/** seconds の間、同じ様子を続けて、流れた曲の名前を返す。 */
function hold(choose, seconds, state) {
  const heard = [];
  for (let t = 0; t < seconds - 1e-6; t += 0.1) heard.push(choose(0.1, { ...town, ...state }));
  return heard;
}

test("エリアと昼夜に合った曲を選ぶ", () => {
  const choose = createChooser();
  assert.equal(choose(0.1, town), "meadow-day");
  assert.equal(hold(choose, HOLD + 0.2, { area: "beach" }).at(-1), "beach-day");
  assert.equal(hold(choose, HOLD + 0.2, { area: "beach", night: 1 }).at(-1), "beach-night");
});

test("エリアの境を続けて行き来しても、曲は替わらない", () => {
  const choose = createChooser();
  choose(0.1, town);
  for (let i = 0; i < 20; i++) {
    assert.deepEqual([...new Set(hold(choose, HOLD / 2, { area: i % 2 ? "meadow" : "forest" }))], ["meadow-day"]);
  }
});

test("夕方の途中で夜の深さが揺れても、昼と夜の曲は行き来しない", () => {
  const choose = createChooser();
  choose(0.1, town);
  hold(choose, 3, { night: 0.6 });
  assert.deepEqual([...new Set(hold(choose, 3, { night: 0.5 }))], ["meadow-night"]);
});

test("演奏会、キメラ、肝だめし、部屋の中では、すぐに町の曲を止め、出たらすぐ戻る", () => {
  for (const scene of ["concert", "chimera", "scare", "indoors"]) {
    const choose = createChooser();
    choose(0.1, town);
    assert.equal(choose(0.1, { ...town, [scene]: true }), null, scene);
    assert.equal(choose(0.1, { ...town, area: "forest" }), "forest-day", scene);
  }
});

/** 音の時計を手で進められる、音の機能の身代わり。止めた時刻が来た音には、鳴り終わりを知らせる。 */
function fakeAudio() {
  const sources = [];
  const outs = [];
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const context = {
    currentTime: 100,
    createGain: () => ({ gain: param(), connect: (to) => to, disconnect() { this.cut = true; } }),
    createOscillator() {
      const listeners = [];
      const node = {
        frequency: param(), connect: (to) => to, disconnect: () => (node.cut = true),
        addEventListener: (type, listener) => listeners.push(listener),
        start: (at) => (node.startAt = at), stop: (at) => (node.stopAt = at),
        end: () => listeners.forEach((listener) => listener()),
      };
      sources.push(node);
      return node;
    },
  };
  return {
    sources, outs, context,
    get time() { return context.currentTime; },
    open() {
      outs.push(context.createGain());
      return { context, out: outs.at(-1) };
    },
    advance(player, id, seconds) {
      for (let t = 0; t < seconds - 1e-6; t += 0.1) {
        context.currentTime += 0.1;
        player.step(id, 2);
        for (const node of sources) if (!node.cut && node.stopAt <= context.currentTime) node.end();
      }
    },
  };
}

test("曲は終わりまで鳴ると、間を空けずに始めへつながる", () => {
  const audio = fakeAudio();
  const player = createLoopPlayer(audio, TUNES);
  const { notes, seconds } = TUNES["meadow-day"];
  audio.advance(player, "meadow-day", seconds * 2);
  const starts = audio.sources.map(({ startAt }) => startAt);
  assert.ok(starts.length > notes.length * 2 - 1);
  const [first, again] = [starts[0], starts[notes.length]];
  assert.ok(Math.abs(again - first - seconds) < 1e-6, `${again - first}`);
});

test("長く鳴らしても、鳴り終えた音は外れて、つながった部品は増え続けない", () => {
  const audio = fakeAudio();
  const player = createLoopPlayer(audio, TUNES);
  audio.advance(player, "festival-day", 20);
  const early = player.live;
  audio.advance(player, "festival-day", 300);
  assert.ok(player.played > 3000);
  assert.ok(player.live < early + 20 && player.live < 60, `${early} ${player.live}`);
  assert.equal(audio.sources.filter(({ cut }) => !cut).length, player.live);
});

test("曲を替えると音量を交差させ、交差が終わると前の曲を外す", () => {
  const audio = fakeAudio();
  const player = createLoopPlayer(audio, TUNES);
  audio.advance(player, "meadow-day", 5);
  audio.advance(player, "beach-day", 1);
  const [from, to] = player.voices;
  assert.deepEqual([from.id, to.id], ["meadow-day", "beach-day"]);
  assert.ok(Math.abs(from.level + to.level - 1) < 1e-6 && from.level > 0.2 && to.level > 0.2);
  audio.advance(player, "beach-day", 2);
  assert.deepEqual(player.voices.map(({ id }) => id), ["beach-day"]);
  assert.ok(audio.outs[0].cut);
});

test("境を続けて行き来しても、曲は2つより多く重ならず、始めに戻らない", () => {
  const audio = fakeAudio();
  const player = createLoopPlayer(audio, TUNES);
  audio.advance(player, "meadow-day", 6);
  let last = 0;
  for (let i = 0; i < 6; i++) {
    for (const id of ["forest-day", "meadow-day"]) {
      audio.advance(player, id, i % 2 ? 0.5 : 2.5);
      assert.ok(player.voices.length <= 2);
      assert.equal(new Set(player.voices.map((v) => v.id)).size, player.voices.length);
    }
    const { bar } = player.voices.find(({ id }) => id === "meadow-day");
    assert.ok(bar > 0 && bar >= last, `${last} → ${bar}`);
    last = bar;
  }
});

test("昼から夜へは、同じ小節の続きから鳴らす", () => {
  const audio = fakeAudio();
  const player = createLoopPlayer(audio, TUNES);
  audio.advance(player, "meadow-day", TUNES["meadow-day"].bar * 5.5);
  audio.advance(player, "meadow-night", 0.1);
  assert.equal(player.voices.at(-1).bar, 6);
});

test("止めてから鳴らし直すと、続きの小節から始まる。音の時計が止まっている間は何もしない", () => {
  const audio = fakeAudio();
  const player = createLoopPlayer(audio, TUNES);
  audio.advance(player, "field-day", TUNES["field-day"].bar * 3.5);
  audio.advance(player, null, 3);
  assert.equal(player.voices.length, 0);
  audio.advance(player, "field-day", 0.1);
  assert.ok(player.voices[0].bar >= 4);
  const silent = createLoopPlayer({ time: null, open: () => assert.fail() }, TUNES);
  silent.step("field-day", 2);
  assert.equal(silent.played, 0);
});
