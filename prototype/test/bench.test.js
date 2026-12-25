import assert from "node:assert/strict";
import { test } from "node:test";
import { seatsOf, SIZES } from "../src/area-sizes.ts";
import {
  BEACH_SCENES, DEADLINE_SECONDS, FESTIVAL_SCENES, FIELD_SCENES, FOOT_PIXELS, FOREST_SCENES, GOAL_SCENES, HEAD_PIXELS, memoryStorage, missesFps, missesStartup, PLANS, RAIN_SCENES, ROW_PIXELS, rowsOf, Run, SCENES, SHARP_SCENES, slowFrame, summarize, textOf, VILLAGE_SCENES, WHY_SCENES, WIDE_SCENES, whyRowsOf,
} from "../src/bench-plan.ts";

const SPENT = { steps: 10, prepare: 2, draw: 8 };

const scene = (name) => SCENES.find((s) => s.name === name);

/**
 * 画面を描かずに、1コマが frame 秒、場面の移り始めが stall 秒長い機器で、最後まで進める。
 * 返すのは、ページを開いてから終わるまでの秒数。
 */
function measure(run, now, frame, stall = 0) {
  let next = stall;
  while (!run.done) {
    const seconds = frame + next;
    now += seconds;
    next = run.frame(now, { seconds, calls: 100, triangles: 200_000, level: 0, spent: SPENT }) ? stall : 0;
    assert.ok(now < 1000, "終わらない");
  }
  return now;
}

test("5つのエリアと公園と山の昼と夜、ふもとと水車の里と草原の外側の夜、運転中、雨の日、雪の日を、重ならない名前で回る", () => {
  const names = SCENES.map((s) => s.name);
  assert.equal(new Set(names).size, names.length);
  for (const place of ["草原", "海辺", "お祭り広場", "野原", "森", "公園", "頂上", "望遠鏡"]) {
    assert.ok(names.includes(`${place}・昼`) && names.includes(`${place}・夜`), place);
  }
  for (const name of ["ふもと・夜", "水車の里・夜", "住宅地・夜", "大通り・夜", "商店街・夜", "運転中", "雨の日", "雪の日"]) assert.ok(names.includes(name), name);
});

test("外側の組は、5つの地区と展望台の昼と夜を回り、展望台の昼だけは、ふだんの速さを目標にする", () => {
  const places = ["住宅地", "大通り", "商店街", "水辺", "畑", "展望台"];
  assert.deepEqual(WIDE_SCENES.map(({ name }) => name), places.flatMap((place) => [`${place}・昼`, `${place}・夜`]));
  assert.deepEqual(WIDE_SCENES.filter(({ heavy }) => !heavy).map(({ name }) => name), ["展望台・昼"]);
});

test("速い機器では、全部の場面を測り、起動に20秒かかっても3分以内に終わる", () => {
  const run = new Run(SCENES.length, 20);
  const end = measure(run, 20, 1 / 60, 0.3);
  assert.ok(end <= DEADLINE_SECONDS, `${end}`);
  assert.ok(run.results.every(Boolean));
});

test("遅い機器では、1場面を短くして、全部の場面を測ったまま3分以内に終わる", () => {
  const run = new Run(SCENES.length, 40);
  const end = measure(run, 40, 0.3, 2);
  assert.ok(end < 180, `${end}`);
  assert.ok(run.results.every(Boolean));
});

test("間に合わないほど遅い機器では、締め切りで打ち切り、残りは未測定のまま3分以内に終わる", () => {
  const run = new Run(SCENES.length, 100);
  const end = measure(run, 100, 2, 8);
  assert.ok(end < 180, `${end}`);
  assert.equal(run.results.at(-1), null);
  assert.equal(rowsOf(SCENES, run.results).at(-1)[2], "未測定");
});

test("移った直後の長いコマは、速さに数えない", () => {
  const run = new Run(2, 0);
  measure(run, 0, 1 / 50, 3);
  for (const result of run.results) assert.equal(Math.round(result.fps), 50);
});

test("画面を隠すと、その場面を始めから測り直し、隠していた時間は締め切りに数えない", () => {
  const run = new Run(3, 0);
  for (let now = 0.1; now < 3; now += 0.1) run.frame(now, { seconds: 1, calls: 1, triangles: 1, level: 3, spent: SPENT });
  run.redo(103, 100);
  assert.equal(run.phase, "settle");
  assert.equal(run.deadline, DEADLINE_SECONDS + 100);
  assert.deepEqual([...run.redone], [0]);
  measure(run, 103, 1 / 40);
  assert.equal(Math.round(run.results[0].fps), 40);
});

test("fpsはコマの時間の平均から、遅いほうの1コマは95%の位置から出し、画質は終わりの段階を残す", () => {
  const times = [...Array(19).fill(0.02), 0.1];
  const result = summarize(times.map((seconds, i) => ({ seconds, calls: 10 + (i % 2), triangles: 1000, level: i < 10 ? 0 : 1, spent: SPENT })));
  assert.equal(Math.round(result.fps), Math.round(20 / 0.48));
  assert.equal(result.slow, 100);
  assert.equal(result.calls, 10.5);
  assert.equal(result.level, 1);
  assert.equal(slowFrame([0.3, 0.1, 0.2]), 0.3);
  assert.equal(summarize([]), null);
});

test("目標は、ふだん40fps、夜と街の外側と運転中は30fps、起動5秒", () => {
  assert.ok(missesFps(scene("草原・昼"), 39));
  assert.ok(!missesFps(scene("草原・昼"), 40));
  assert.ok(!missesFps(scene("雨の日"), 40) && missesFps(scene("雨の日"), 39));
  for (const name of ["草原・夜", "公園・昼", "住宅地・夜", "運転中"]) {
    assert.ok(!missesFps(scene(name), 30) && missesFps(scene(name), 29), name);
  }
  assert.ok(!missesStartup(5.04) && missesStartup(5.1));
});

test("画面に出す値が目標ちょうどなら、未達の印を付けない", () => {
  assert.ok(!missesFps(scene("草原・昼"), 39.6));
});

test("結果の表は、場面ごとに1行で、届かない値に色ではなく文字の印を付ける", () => {
  const results = SCENES.map(() => ({ fps: 35, slow: 40, calls: 160, triangles: 340_000, level: 2, spent: SPENT }));
  const rows = rowsOf(SCENES, results);
  assert.equal(rows.length, SCENES.length);
  assert.ok(rows.every((row) => row.length === PLANS.on.columns.length));
  assert.deepEqual(rows[0], ["草原・昼", "40", "×35", "40", "160", "34", "2"]);
  assert.deepEqual(rows[1], ["草原・夜", "30", "35", "40", "160", "34", "2"]);
});

test("写す文には、画面、起動の内訳、全部の場面が入る", () => {
  const text = textOf(PLANS.on, {
    taken: "2026/12/24 15:00", screen: "390×664・3倍", renderer: "WebGL", startLevel: 2,
    startup: { total: 9.6, parts: [["取り寄せ", 1], ["町", 8.6]] }, seconds: 160, results: SCENES.map(() => null), notes: [],
  });
  for (const part of ["390×664・3倍", "WebGL", "起動 ×9.6秒", "取り寄せ1.0 町8.6", ...SCENES.map((s) => s.name)]) assert.ok(text.includes(part), part);
});

test("結果の行の数は、ブラウザの帯を除いた縦長の画面（390×664）に、縮めずに収まる", () => {
  assert.ok(HEAD_PIXELS + ROW_PIXELS * (SCENES.length + 1) + FOOT_PIXELS <= 664);
});

test("その場限りの入れ物は、渡した記録だけを持って始まる", () => {
  const storage = memoryStorage({ a: "1", b: null });
  assert.deepEqual([storage.length, storage.key(0), storage.getItem("a"), storage.getItem("b")], [1, "a", "1", null]);
  storage.setItem("c", "3");
  storage.removeItem("a");
  assert.deepEqual([storage.length, storage.getItem("c"), storage.getItem("a")], [1, "3", null]);
});

test("原因を切り分ける組は、同じ場面のそのままと、仕事を1つずつ抜いた形を続けて測り、1分半で終わる", () => {
  for (const scene of WHY_SCENES.filter(({ without }) => without)) {
    const { without, name, ...same } = scene;
    const { name: base, ...original } = WHY_SCENES.find((s) => name.startsWith(s.name) && !s.without);
    assert.deepEqual(same, original, name);
  }
  assert.deepEqual(WHY_SCENES.filter(({ without }) => !without).map(({ name }) => name), ["草原・昼", "草原・夜", "森・夜", "頂上・昼", "雨の日", "雪の日"]);
  assert.equal(new Set(WHY_SCENES.map(({ name }) => name)).size, WHY_SCENES.length);
  assert.ok(new Run(WHY_SCENES.length, 5).remaining(5) <= 90);
});

test("原因の表は、1コマの時間を、計算、支度、描く指示と、その残りに分けて出す", () => {
  const row = whyRowsOf([WHY_SCENES[0]], [{ fps: 25, slow: 50, calls: 160, triangles: 1, level: 3, spent: SPENT }])[0];
  assert.deepEqual(row, ["草原・昼", "25", "10.0", "2.0", "8.0", "20.0", "160"]);
  assert.equal(row.length, PLANS.why.columns.length);
});

test("足した効果は、同じ細かさのまま1つずつ足して、それぞれに掛かる時間を分けて見られる", () => {
  const looks = SHARP_SCENES.filter(({ name, draws }) => name.startsWith("草原・夜") && draws.pixelRatio === 2).map(({ draws }) => draws);
  assert.deepEqual(looks.map(({ shadows, glow }) => [shadows, glow]), [[false, false], [true, false], [true, true]]);
});

test("細かさを比べる組は、同じ場面を、画素の細かさだけを変えて並べ、3分以内に終わる", () => {
  for (const base of ["草原・昼", "草原・夜", "森・夜", "雨の日"]) {
    const group = SHARP_SCENES.filter(({ name }) => name.startsWith(base));
    const plain = group.filter(({ draws }) => !draws.shadows);
    assert.deepEqual(plain.map(({ draws }) => draws.pixelRatio), [1, 1.25, 1.5, 2]);
    assert.ok(plain.every(({ draws }) => !draws.glow));
    const { name, ...original } = SCENES.find((s) => s.name === base);
    for (const { name: _, draws, ...scene } of group) assert.deepEqual(scene, original);
  }
  assert.equal(new Set(SHARP_SCENES.map(({ name }) => name)).size, SHARP_SCENES.length);
  assert.ok(new Run(SHARP_SCENES.length, 5).remaining(5) <= 120);
});

test("雨の日を切り分ける組は、画質をそろえたまま、影、雨粒、傘のどれか、または雨粒と傘を抜いた姿と、粗い刻みの姿を測る", () => {
  const rain = RAIN_SCENES.find(({ name }) => name === "雨");
  const { name: _, ...original } = scene("雨の日");
  const changes = RAIN_SCENES.filter(({ name, sky }) => sky === "rain" && !name.endsWith("2回目")).map(({ name: _, level, draws, coarse, bare, ...same }) => {
    assert.deepEqual(same, original);
    assert.equal(level, rain.level);
    return { shadows: draws?.shadows, pixelRatio: draws?.pixelRatio, coarse, bare };
  });
  const plain = { shadows: undefined, pixelRatio: undefined, coarse: undefined, bare: undefined };
  assert.deepEqual(changes, [
    plain, { ...plain, coarse: true }, { ...plain, shadows: false, pixelRatio: 2 },
    { ...plain, bare: ["drops"] }, { ...plain, bare: ["umbrellas"] }, { ...plain, bare: ["drops", "umbrellas"] },
  ]);
});

test("雨の日を切り分ける組は、2回目を逆の順に、重ならない名前で測り、2分以内に終わって1枚の画面写真に収まる", () => {
  const names = RAIN_SCENES.map(({ name }) => name);
  const half = names.length / 2;
  assert.deepEqual(names.slice(half), names.slice(0, half).map((name) => `${name}・2回目`).reverse());
  assert.equal(new Set(names).size, names.length);
  assert.ok(new Run(names.length, 5).remaining(5) <= 120);
  assert.ok(HEAD_PIXELS + ROW_PIXELS * (names.length + 1) + FOOT_PIXELS <= 664);
});

test("速さの達成を確かめる組は、ふだんの場面、草原の外側と展望台、広げた5つの町を1回で回り、3分以内に終わって1枚の画面写真に収まる", () => {
  const { scenes } = PLANS.goal;
  assert.equal(scenes, GOAL_SCENES);
  assert.equal(new Set(scenes.map(({ name }) => name)).size, scenes.length);
  assert.deepEqual(new Set(scenes.map(({ area }) => area)), new Set(["meadow", "forest", "mountain", "beach", "festival", "field", "village"]));
  for (const scene of WIDE_SCENES) assert.ok(scenes.includes(scene), scene.name);
  assert.ok(scenes.some(({ sky }) => sky === "rain") && scenes.some(({ driving }) => driving));
  assert.ok(new Run(scenes.length, 5).remaining(5) <= 165);
  assert.ok(HEAD_PIXELS + ROW_PIXELS * (scenes.length + 1) + FOOT_PIXELS <= 664);
});

for (const [id, scenes, places] of [
  ["beach", BEACH_SCENES, ["岬", "岬の先", "東の浜", "北の林"]],
  ["festival", FESTIVAL_SCENES, ["回転木馬", "遊歩道"]],
  ["field", FIELD_SCENES, ["牧場", "迷路", "西の外側"]],
  ["forest", FOREST_SCENES, ["きのこの谷", "森の泉"]],
  ["village", VILLAGE_SCENES, ["里の花畑", "里の茶畑"]],
]) {
  test(`広げた町の組 ${id} は、町の中の場所を昼と夜に回り、1枚の画面写真に収まり、今の場面は増えない`, () => {
    const { x, z, half } = seatsOf(SIZES)[id];
    assert.equal(PLANS[id].scenes, scenes);
    assert.deepEqual(scenes.map(({ name }) => name), places.flatMap((place) => [`${place}・昼`, `${place}・夜`]));
    for (const { area, at, look } of scenes) {
      assert.equal(area, id);
      for (const [px, pz] of [at, look]) assert.ok(Math.max(Math.abs(px - x), Math.abs(pz - z)) < half);
    }
    assert.ok(HEAD_PIXELS + ROW_PIXELS * (scenes.length + 1) + FOOT_PIXELS <= 664);
    assert.ok(!SCENES.some(({ name }) => scenes.some((s) => s.name === name)));
  });
}
