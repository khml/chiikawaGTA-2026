import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE, byDistance, SIZES } from "../src/area-sizes.ts";

test("町をまたぐ依頼の時間は、2.5までの広さでは決めたとおりで、町を広げると道のりの分だけ延びる", () => {
  assert.equal(byDistance(95, ["forest", "meadow"], BASE), 95);
  // 森と草原の間は110mから140mになる
  assert.equal(byDistance(110, ["forest", "meadow"], SIZES), 140);
  assert.equal(byDistance(300, ["meadow", "beach", "festival", "meadow"], BASE), 300);
});

test("里から山へ行く道のりは、草原を通って数える", () => {
  // 里→森→草原→野原→山
  const before = 80 + 110 + 110 + 95;
  const after = 125 + 140 + 125 + 110;
  assert.equal(byDistance(before, ["village", "mountain"], SIZES), after);
});

test("時間を計らない依頼は、町を広げても時間を計らない", () => {
  assert.equal(byDistance(undefined, ["field", "beach"], SIZES), undefined);
});

test("表に無い町だけを回る依頼は、時間を変えない", () => {
  assert.equal(byDistance(60, ["playground", "somewhere"], SIZES), 60);
});
