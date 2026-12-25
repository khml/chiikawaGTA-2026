import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { confirm, incomparable, judge, LIMITS, median } from "../measure/judge.ts";
import { fpsOf, forecast, loadOf, PHONE } from "../measure/phone.ts";
import { SCENES } from "../src/bench-plan.ts";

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

  it("測り直しても同じ向きに差が出たときだけ、重くなった、軽くなったと認める", () => {
    const settled = (first, second) => {
      const [before, after] = [first, second].map((times) => steady.map((value) => value * times));
      return confirm(judge(steady, before, LIMITS.time), steady, after, LIMITS.time).verdict;
    };
    assert.equal(settled(1.2, 1.2), "重くなった");
    assert.equal(settled(0.8, 0.8), "軽くなった");
    assert.equal(settled(1.2, 1), "変わらない");
    assert.equal(settled(1.2, 0.8), "変わらない");
  });

  it("測り直しで値が欠けたら、変わらないとはせず、測れなかったとする", () => {
    assert.equal(confirm(judge([100], [120], LIMITS.time), [100], [NaN], LIMITS.time).verdict, "測れなかった");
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

describe("実機での速さの見込み", () => {
  const near = (actual, expected, slack = 1) => assert.ok(Math.abs(actual - expected) <= slack, `${actual} と ${expected}`);

  it("何も変わらなければ、実機で測った速さのまま", () => {
    for (const [name, fps] of [["草原・昼", 40], ["森・夜", 55], ["雨の日", 35]]) near(forecast(PHONE[name], 1, 1), fps);
  });

  it("計算をなくすと、実機で計算を止めて測ったときと同じく、画面の上限の60になる", () => {
    for (const load of Object.values(PHONE)) assert.equal(forecast(load, 0, 1), 60);
  });

  it("計算を2割軽くすると、1コマに進む刻みも減るので、2割より大きく速くなる", () => {
    assert.ok(forecast(loadOf(28, 20.7, 8.1), 0.8, 1) > 28 * 1.2);
  });

  it("計算が追いつかない重さでも、1コマに追う刻みの上限で止まり、0にはならない", () => {
    near(fpsOf({ tick: 50, draw: 10, rest: 10 }), 1000 / 220, 0.01);
  });

  it("1コマに重なった計算を、1刻みあたりに直す", () => {
    near(loadOf(30, 20, 5).tick, 10, 0.01);
  });
});

describe("2つの版で、同じ物を測れる場面か", () => {
  const peak = { at: [2.5, -241.8], scope: true };
  const standing = { center: { x: 0, z: -235 }, scope: true };

  it("町の中心と、使う物がそろっていれば、比べられる", () => {
    assert.equal(incomparable(peak, standing, standing), undefined);
  });

  it("決まった座標の場面は、町が動いていたら比べられず、両方の中心を理由に残す", () => {
    assert.equal(incomparable(peak, { ...standing, center: { x: 0, z: -205 } }, standing), "町の中心が違う（0,-205 → 0,-235）");
  });

  it("道の途中を使う場面は、町が動いても比べられる", () => {
    assert.equal(incomparable({}, { center: { x: 0, z: 94 }, scope: false }, { center: { x: 0, z: 124 }, scope: false }), undefined);
  });

  it("町や望遠鏡がない版の名前を、理由に残す", () => {
    assert.equal(incomparable({}, { center: null, scope: false }, standing), "比べる版に、この町がない");
    assert.equal(incomparable(peak, standing, { ...standing, scope: false }), "いまの版の、測る場所に望遠鏡がない");
  });
});
