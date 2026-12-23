import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { judge, LIMITS, median } from "../measure/judge.ts";
import { SCENES } from "../measure/scenes.mjs";

const verdict = (base, now, limit = LIMITS.time) => judge(base, now, limit).verdict;

describe("前の版より重くなったかの判定", () => {
  const steady = [100, 102, 98, 101, 99, 103, 100];

  it("揺れの範囲の差は、変わらないとする", () => {
    assert.equal(verdict(steady, [103, 99, 101, 98, 104, 100, 97]), "変わらない");
  });

  it("どの対でも2割遅ければ、重くなったとする", () => {
    assert.equal(verdict(steady, steady.map((value) => value * 1.2)), "重くなった");
  });

  it("どの対でも2割速ければ、軽くなったとする", () => {
    assert.equal(verdict(steady, steady.map((value) => value * 0.8)), "軽くなった");
  });

  it("途中から機械が遅くなっても、両方の版が同じだけ遅ければ、変わらないとする", () => {
    const slowing = steady.map((value, i) => value * (i > 3 ? 2 : 1));
    assert.equal(verdict(slowing, slowing.map((value) => value * 1.01)), "変わらない");
  });

  it("1回だけ大きく遅れても、重くなったとはしない", () => {
    assert.equal(verdict(steady, [100, 400, 98, 101, 99, 103, 100]), "変わらない");
  });

  it("差の向きがそろわなければ、中央値が増えていても、重くなったとはしない", () => {
    assert.equal(verdict([100, 100, 100, 100, 100], [115, 115, 115, 80, 80]), "変わらない");
  });

  it("数は、時間より小さい差で重くなったとする", () => {
    assert.equal(verdict([400, 400, 400], [424, 424, 424], LIMITS.count), "重くなった");
    assert.equal(verdict([400, 400, 400], [424, 424, 424], LIMITS.time), "変わらない");
  });

  it("欠けた値や数でない値があれば、合格にせず、測れなかったとする", () => {
    for (const now of [[], [100, 100], [100, NaN, 100], [100, 0, 100]]) assert.equal(verdict([100, 100, 100], now), "測れなかった");
  });

  it("偶数個の中央値は、真ん中の2つの平均", () => {
    assert.equal(median([4, 1, 3, 2]), 2.5);
  });
});

describe("測る場面", () => {
  it("5つのエリアの昼と夜、草原の外側、運転中、雨と雪の日がそろっている", () => {
    const at = (area, night) => SCENES.some((scene) => scene.area === area && Boolean(scene.night) === night);
    for (const area of ["meadow", "field", "festival", "beach", "forest"]) assert.ok(at(area, false) && at(area, true), area);
    assert.ok(SCENES.some(({ at: spot }) => spot && Math.hypot(...spot) > 30));
    assert.ok(SCENES.some(({ driving }) => driving));
    for (const sky of ["rain", "snow"]) assert.ok(SCENES.some((scene) => scene.sky === sky), sky);
  });

  it("名前が重ならない", () => {
    assert.equal(new Set(SCENES.map(({ name }) => name)).size, SCENES.length);
  });
});
