import test from "node:test";
import assert from "node:assert/strict";
import { createSound, CUES, TUNE } from "../src/race/sound.ts";

test("曲の音は始まりの順に並び、1周の中に収まる", () => {
  assert.ok(TUNE.notes.length > 40);
  TUNE.notes.forEach((note, i) => {
    assert.ok(note.at >= (TUNE.notes[i - 1]?.at ?? 0));
    assert.ok(note.at + note.seconds <= TUNE.seconds + 1e-9);
    assert.ok(note.hertz > 40 && note.hertz < 2000);
  });
});

test("合図、ダッシュ、アイテム、ゴールの効果音がある", () => {
  for (const cue of ["count", "go", "dash", "item", "goal"]) assert.ok(CUES[cue].notes.length, cue);
});

test("一時停止後は画面を戻しても音を再開せず、続けると同じ音源で再開する", (t) => {
  const contexts = [];
  const saved = { document: globalThis.document, AudioContext: globalThis.AudioContext };
  t.after(() => Object.assign(globalThis, saved));
  globalThis.document = { hidden: false };
  globalThis.AudioContext = class {
    state = "suspended";
    sampleRate = 100;
    constructor() { contexts.push(this); }
    createDynamicsCompressor() { return { connect() {} }; }
    createGain() { return { gain: {}, connect() {} }; }
    createBuffer() { return { getChannelData: () => new Float32Array(50) }; }
    suspend() { this.state = "suspended"; }
    resume() { this.state = "running"; }
  };
  const sound = createSound(null);
  sound.start();
  assert.equal(contexts[0].state, "running");
  sound.pause(true);
  assert.equal(contexts[0].state, "suspended");
  document.hidden = true;
  sound.showHidden();
  document.hidden = false;
  sound.showHidden();
  sound.start();
  assert.equal(contexts[0].state, "suspended");
  sound.pause(false);
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].state, "running");
});
