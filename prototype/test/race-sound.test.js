import test from "node:test";
import assert from "node:assert/strict";
import { CUES, TUNE } from "../src/race/sound.ts";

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
