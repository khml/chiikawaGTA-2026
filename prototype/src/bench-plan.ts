// 実機の速さを自動で測るときの、場面、時間の割り当て、進み方、まとめ方。描画なしで確かめられるよう、画面は扱わない。

import { seatsOf, SIZES, type TownId } from "./area-sizes.ts";
import { SPRING, VALLEY } from "./areas/forest/deep-plan.ts";
import { GARDEN, TEA } from "./areas/village/farm-plan.ts";
import { type Level, LEVELS } from "./quality.ts";

export interface Scene {
  name: string;
  area: string;
  /** 立つ場所と見る先。どちらも省くと、そのエリアの道の上から真ん中を見る。 */
  at?: number[];
  look?: number[];
  /** look の代わりに、視点の向きを直に決める。 */
  yaw?: number;
  night?: boolean;
  sky?: "rain" | "snow";
  season?: "winter";
  driving?: boolean;
  /** 望遠鏡をのぞく。 */
  scope?: boolean;
  /** 展望台の上に昇る。 */
  deck?: boolean;
  /** 夜、街の外側、運転中は、目標の速さが低い。 */
  heavy?: boolean;
  /** 遅い原因を切り分けるために、抜く仕事。 */
  without?: Without;
  /** 比べるために当てる画質。 */
  draws?: Level;
  /** 比べるために固定する、画質の段階。省くと、いちばん低い段階。 */
  level?: number;
  /** level を固定したときに、町の計算も粗い刻みにする。 */
  coarse?: boolean;
  /** 天気の見た目から抜く物。 */
  bare?: RainPart[];
}

/** 雨の日にだけ描く物。 */
export type RainPart = "drops" | "umbrellas";

/** 町の計算と、計算の回数を減らす粗い刻み。 */
export type Without = "steps" | "coarse";

type Place = Omit<Scene, "night">;

const dayAndNight = (place: Place): Scene[] => [{ ...place, name: `${place.name}・昼` }, { ...place, name: `${place.name}・夜`, night: true, heavy: true }];

const AREAS = [["草原", "meadow"], ["野原", "field"], ["お祭り広場", "festival"], ["海辺", "beach"], ["森", "forest"]];
const { mountain: peak } = seatsOf(SIZES);
const MOUNTAIN: Place[] = [
  { name: "頂上", area: "mountain", at: [0, peak.z - 6], yaw: 3.14 },
  { name: "望遠鏡", area: "mountain", at: [2.5, peak.z - 6.8], yaw: 3.14, scope: true },
];
const OUTSIDE: Place[] = [
  { name: "住宅地・夜", area: "meadow", at: [34, -21], look: [16, -31] },
  { name: "大通り・夜", area: "meadow", at: [-20, -44], look: [20, -46] },
  { name: "商店街・夜", area: "meadow", at: [8, 44], look: [22, 30] },
];

// 手元で測る道具（measure/run.mjs）も、この一覧を使う。結果を見比べるため
export const SCENES: Scene[] = [
  ...AREAS.flatMap(([name, area]) => dayAndNight({ name, area })),
  ...dayAndNight({ name: "公園", area: "meadow", at: [-28, -13], look: [-37, -29] }).map((scene) => ({ ...scene, heavy: true })),
  ...OUTSIDE.map((place): Scene => ({ ...place, night: true, heavy: true })),
  ...MOUNTAIN.flatMap(dayAndNight),
  // 3分に収めるため、ここは重い夜だけにする
  { name: "ふもと・夜", area: "mountain", at: [0, peak.z + 31], yaw: 0, night: true, heavy: true },
  { name: "水車の里・夜", area: "village", night: true, heavy: true },
  { name: "運転中", area: "meadow", driving: true, heavy: true },
  { name: "雨の日", area: "meadow", sky: "rain" },
  { name: "雪の日", area: "meadow", sky: "snow", season: "winter" },
];

/**
 * 草原の外側と、街を見渡す展望台の組。
 * SCENES に足すと1場面が短くなって値がぶれるので、分けて測る。
 */
export const WIDE_SCENES: Scene[] = [
  ...[
    { name: "住宅地", at: [34, -21], look: [16, -31] }, { name: "大通り", at: [-20, -44], look: [20, -46] },
    { name: "商店街", at: [8, 44], look: [22, 30] }, { name: "水辺", at: [-34, 30], look: [-46, 40] }, { name: "畑", at: [40, 24], look: [50, 36] },
  ].flatMap((place) => dayAndNight({ ...place, area: "meadow" })).map((scene) => ({ ...scene, heavy: true })),
  ...dayAndNight({ name: "展望台", area: "meadow", deck: true }),
];

/** 町の中心からの位置で書いた場所を、世界の座標にする。 */
const inTown = (area: TownId, places: (Place & { at: number[]; look: number[] })[]) => {
  const { x, z } = seatsOf(SIZES)[area];
  return places.map((place) => ({ ...place, area, at: [x + place.at[0], z + place.at[1]], look: [x + place.look[0], z + place.look[1]] }));
};

/** 広げた海辺の組。いまの場面の値と前後を比べられるよう、SCENES には足さない。 */
export const BEACH_SCENES: Scene[] = inTown("beach", [
  { name: "岬", area: "beach", at: [-40, 8], look: [-44, 40] },
  { name: "岬の先", area: "beach", at: [-43.5, 36], look: [0, 14] },
  { name: "東の浜", area: "beach", at: [40, 0], look: [52, 16] },
  { name: "北の林", area: "beach", at: [-20, -34], look: [-50, -50] },
]).flatMap(dayAndNight).map((scene) => ({ ...scene, heavy: true }));

/** 広げたお祭り広場の組。 */
export const FESTIVAL_SCENES: Scene[] = inTown("festival", [
  { name: "回転木馬", area: "festival", at: [21, -7], look: [29, -12] },
  { name: "遊歩道", area: "festival", at: [-31, -24], look: [-37, 1] },
]).flatMap(dayAndNight).map((scene) => ({ ...scene, heavy: true }));

/** 広げた野原の組。 */
export const FIELD_SCENES: Scene[] = inTown("field", [
  { name: "牧場", area: "field", at: [24, 4], look: [34, 0] },
  { name: "迷路", area: "field", at: [6, 23], look: [20, 32] },
  { name: "西の外側", area: "field", at: [-30, -12], look: [-38, 14] },
]).flatMap(dayAndNight).map((scene) => ({ ...scene, heavy: true }));

/** 広げた森の組。 */
export const FOREST_SCENES: Scene[] = inTown("forest", [
  { name: "きのこの谷", area: "forest", at: [VALLEY.x + 8, VALLEY.z - 8], look: [VALLEY.x, VALLEY.z] },
  { name: "森の泉", area: "forest", at: [SPRING.x - 8, SPRING.z], look: [SPRING.x, SPRING.z] },
]).flatMap(dayAndNight).map((scene) => ({ ...scene, heavy: true }));

/** 広げた里の組。 */
export const VILLAGE_SCENES: Scene[] = inTown("village", [
  { name: "里の花畑", area: "village", at: [2, GARDEN.maxZ + 6], look: [-2, GARDEN.minZ] },
  { name: "里の茶畑", area: "village", at: [TEA.maxX + 5, 4], look: [TEA.minX, 0] },
]).flatMap(dayAndNight).map((scene) => ({ ...scene, heavy: true }));

/**
 * 決めた速さを満たすかを、実機の1回の測定で確かめる組。町ごとの組を何度も開いてもらわずに済ませる。
 * 結果が画面写真1枚に収まる数に絞ったので、広げた町は、重い夜だけを1か所ずつ見る。
 */
export const GOAL_SCENES: Scene[] = [
  ...SCENES.filter(({ name }) => ["草原・昼", "草原・夜", "森・夜", "頂上・昼", "頂上・夜", "運転中", "雨の日"].includes(name)),
  ...WIDE_SCENES,
  ...[BEACH_SCENES, FESTIVAL_SCENES, FIELD_SCENES, FOREST_SCENES, VILLAGE_SCENES].map((scenes) => scenes.find(({ night }) => night)),
];

const LACKS: Record<Without, string> = { steps: "計算なし", coarse: "細かい刻み" };
const compared = (name: string, lacks: Without[]): Scene[] => {
  const scene = SCENES.find((s) => s.name === name);
  return [scene, ...lacks.map((without) => ({ ...scene, name: `${name}・${LACKS[without]}`, without }))];
};

/** 遅い原因を切り分ける組。同じ場面から仕事を1つずつ抜いて、どれを抜くと速くなるかを見る。 */
export const WHY_SCENES: Scene[] = [
  ...compared("草原・昼", ["coarse", "steps"]),
  ...["草原・夜", "森・夜", "頂上・昼", "雨の日", "雪の日"].flatMap((name) => compared(name, ["coarse"])),
];

const SHARP: [string, Level][] = [1, 1.25, 1.5, 2].map((pixelRatio) => [`${pixelRatio}倍`, { pixelRatio, shadows: false, glow: false }]);
const sharpened = (name: string, looks: [string, Level][]): Scene[] => {
  const scene = SCENES.find((s) => s.name === name);
  return looks.map(([look, draws]) => ({ ...scene, name: `${name}・${look}`, draws }));
};

const SHADOWED: [string, Level] = ["2倍と影", { pixelRatio: 2, shadows: true, glow: false }];
const GLOWING: [string, Level] = ["2倍と影とにじみ", { pixelRatio: 2, shadows: true, glow: true }];

/** 絵の細かさと、足した効果をどこまで使えるかを見る組。1つずつ足して、それぞれに掛かる時間を分けて見る。にじみは夜だけ働く。 */
export const SHARP_SCENES: Scene[] = [
  ...sharpened("草原・昼", [...SHARP, SHADOWED]),
  ...sharpened("草原・夜", [...SHARP, SHADOWED, GLOWING]),
  ...["森・夜", "雨の日"].flatMap((name) => sharpened(name, SHARP)),
];

// 雨の日に目標へ届かなかったときの段階。にじみは昼には働かない
const RAIN_LEVEL = 1;
const UNSHADED: Level = { ...LEVELS[RAIN_LEVEL], shadows: false };
const RAIN_LOOKS: [string, string, Partial<Scene>][] = [
  ["草原・昼", "晴れ", {}],
  ["草原・昼", "晴れ・影なし", { draws: UNSHADED }],
  ["雨の日", "雨", {}],
  ["雨の日", "雨・粗い刻み", { coarse: true }],
  ["雨の日", "雨・影なし", { draws: UNSHADED }],
  ["雨の日", "雨・粒なし", { bare: ["drops"] }],
  ["雨の日", "雨・傘なし", { bare: ["umbrellas"] }],
  ["雨の日", "雨・粒も傘もなし", { bare: ["drops", "umbrellas"] }],
];
const rainy = RAIN_LOOKS.map(([base, name, look]): Scene => ({ ...SCENES.find((s) => s.name === base), name, level: RAIN_LEVEL, ...look }));

/**
 * 雨の日が遅い理由を切り分ける組。
 * 端末が熱くなるほど後ろの場面が遅く出るので、2回目は逆の順に測り、2回の平均で比べられるようにする。
 */
export const RAIN_SCENES: Scene[] = [...rainy, ...rainy.map((scene) => ({ ...scene, name: `${scene.name}・2回目` })).reverse()];

export const TARGETS = { fps: 40, heavyFps: 30, startup: 5 };

// ページを開いてからの秒数。3分の約束に、最後の1コマが長引く分の余りを残す
export const DEADLINE_SECONDS = 170;
export const SCENE_SECONDS = 6;
// 移った直後の1、2コマは形とシェーダーを作るので長い。遅い機器では時間だけで区切ると、それを測ってしまう
const SETTLE_FRAMES = 3;
const MEASURE_FRAMES = 2;

/** 残りの場面で、残り時間を分け合う。 */
export const slotSeconds = (now: number, deadline: number, left: number, most = SCENE_SECONDS) =>
  Math.max(0, Math.min(most, (deadline - now) / left));

// 移った直後に長く止まる機器でも、測る長さがこれより短くならないようにする
const LEAST_REST_SECONDS = 1.5;

/**
 * 1場面の内訳。settle は測らずに待つ時間、adapt は画質の切り替えだけを働かせる時間。
 * adapt と measure は、支度に実際にかかった秒数 spent を引いた残りから決める。
 * 先に決めると、支度の長い機器で場面の枠を超え続けて、後ろの場面を測れなくなる。
 * 枠が6秒なら adapt は2秒で、quality.ts が1回判断する長さになる。
 */
export const settleOf = (slot: number) => slot / 4;
export function restOf(slot: number, spent: number) {
  const rest = Math.max(LEAST_REST_SECONDS, slot - spent);
  return { adapt: rest * (4 / 9), measure: rest * (5 / 9) };
}

/** 遅いほうの5%にあたる1コマの秒数。 */
export const slowFrame = (times: number[]) => [...times].sort((a, b) => a - b)[Math.floor(times.length * 0.95)];

/** 1コマの内訳のミリ秒。steps は町の計算、prepare は描く前の支度、draw は描く指示。残りは、絵ができるのを待つ時間。 */
export interface Spent { steps: number; prepare: number; draw: number }
export interface Measured { fps: number; slow: number; calls: number; triangles: number; level: number; spent: Spent }
export interface Sample { seconds: number; calls: number; triangles: number; level: number; spent: Spent }

export function summarize(samples: Sample[]): Measured | null {
  if (!samples.length) return null;
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    fps: 1 / mean(samples.map((s) => s.seconds)),
    slow: slowFrame(samples.map((s) => s.seconds)) * 1000,
    calls: mean(samples.map((s) => s.calls)),
    triangles: mean(samples.map((s) => s.triangles)),
    level: samples.at(-1).level,
    spent: { steps: mean(samples.map((s) => s.spent.steps)), prepare: mean(samples.map((s) => s.spent.prepare)), draw: mean(samples.map((s) => s.spent.draw)) },
  };
}

// 目標の判定は、画面に出す丸めた値で行う。「40」と出ているのに未達の印が付くと読み違える
export const missesFps = (scene: Scene, fps: number) => Math.round(fps) < (scene.heavy ? TARGETS.heavyFps : TARGETS.fps);
export const missesStartup = (seconds: number) => Number(seconds.toFixed(1)) > TARGETS.startup;

export type Phase = "settle" | "adapt" | "measure";

/**
 * 場面を順に進める。時刻はページを開いてからの秒数。
 * コマ数ではなく時間で区切るので、遅い機器でも締め切りを超えない。
 */
export class Run {
  count: number;
  deadline: number;
  most: number;
  index = 0;
  phase: Phase = "settle";
  results: (Measured | null)[];
  /** 画面を隠されて測り直した場面。 */
  redone = new Set<number>();
  done = false;
  #started = 0;
  #frames = 0;
  #samples: Sample[] = [];
  #slot = 0;
  #rest = restOf(0, 0);

  constructor(count: number, now: number, { deadline = DEADLINE_SECONDS, most = SCENE_SECONDS } = {}) {
    this.count = count;
    this.deadline = deadline;
    this.most = most;
    this.results = Array(count).fill(null);
    this.#enter(now);
  }

  #enter(now: number) {
    this.#slot = (slotSeconds(now, this.deadline, this.count - this.index, this.most));
    this.#samples = [];
    this.#turn("settle", now);
  }

  #turn(phase: Phase, now: number) {
    this.phase = phase;
    this.#started = now;
    this.#frames = 0;
  }

  /** 今の場面を始めから測り直す。away は画面を隠していた秒数で、締め切りに数えない。 */
  redo(now: number, away: number) {
    if (this.done) return;
    this.deadline += away;
    this.redone.add(this.index);
    this.#enter(now);
  }

  /** 1コマ描くたびに呼ぶ。次の場面へ移ったら true。 */
  frame(now: number, sample: Sample) {
    if (this.done) return false;
    this.#frames++;
    const spent = now - this.#started;
    const late = now >= this.deadline;
    if (this.phase === "settle") {
      if (!late && spent >= settleOf(this.#slot) && this.#frames >= SETTLE_FRAMES) {
        this.#rest = restOf(this.#slot, spent);
        this.#turn("adapt", now);
      }
    } else if (this.phase === "adapt") {
      if (!late && spent >= this.#rest.adapt) this.#turn("measure", now);
    } else if (sample.seconds > 0) this.#samples.push(sample);
    const measured = this.phase === "measure" && spent >= this.#rest.measure && this.#samples.length >= MEASURE_FRAMES;
    if (!measured && !late) return false;
    this.results[this.index] = summarize(this.#samples);
    // 締め切りを過ぎたら、残りは測らなかったことにして結果を出す
    if (late || this.index === this.count - 1) {
      this.done = true;
      return false;
    }
    this.index++;
    this.#enter(now);
    return true;
  }

  /** 終わるまでの秒数の見込み。 */
  remaining(now: number) {
    return Math.max(0, Math.min(this.deadline - now, (this.count - this.index) * this.most));
  }
}

export interface Report {
  taken: string;
  screen: string;
  renderer: string;
  startLevel: number;
  startup: { total: number; parts: [string, number][] };
  seconds: number;
  results: (Measured | null)[];
  notes: string[];
}

export const MISS = "×";

/** 結果の表の1行。列は、場面、目標、fps、遅いほうの1コマ(ms)、描く回数、三角形(万)、画質。 */
export function rowsOf(scenes: Scene[], results: (Measured | null)[]) {
  return scenes.map((scene, i) => {
    const result = results[i];
    const target = String(scene.heavy ? TARGETS.heavyFps : TARGETS.fps);
    if (!result) return [scene.name, target, "未測定", "-", "-", "-", "-"];
    const { fps, slow, calls, triangles, level } = result;
    return [scene.name, target, `${missesFps(scene, fps) ? MISS : ""}${fps.toFixed(0)}`, slow.toFixed(0), calls.toFixed(0),
      (triangles / 10_000).toFixed(0), String(level)];
  });
}

export const COLUMNS = ["場面", "目標", "fps", "遅ms", "描く", "三角万", "画質"];

/** 内訳の表の1行。 */
export function whyRowsOf(scenes: Scene[], results: (Measured | null)[]) {
  return scenes.map(({ name }, i) => {
    const result = results[i];
    if (!result) return [name, "未測定", "-", "-", "-", "-", "-"];
    const { fps, calls, spent: { steps, prepare, draw } } = result;
    const rest = Math.max(0, 1000 / fps - steps - prepare - draw);
    return [name, fps.toFixed(0), ...[steps, prepare, draw, rest].map((ms) => ms.toFixed(1)), calls.toFixed(0)];
  });
}

export const WHY_COLUMNS = ["場面", "fps", "計算ms", "支度ms", "描くms", "残りms", "描く"];

/** 測り方。場面の組と、結果の表の形。adapts は、ふだん遊ぶときと同じに、場面の重さに合わせて画質を変えること。 */
export const PLANS = {
  on: { scenes: SCENES, columns: COLUMNS, rowsOf, adapts: true },
  wide: { scenes: WIDE_SCENES, columns: COLUMNS, rowsOf, adapts: true },
  beach: { scenes: BEACH_SCENES, columns: COLUMNS, rowsOf, adapts: true },
  festival: { scenes: FESTIVAL_SCENES, columns: COLUMNS, rowsOf, adapts: true },
  field: { scenes: FIELD_SCENES, columns: COLUMNS, rowsOf, adapts: true },
  forest: { scenes: FOREST_SCENES, columns: COLUMNS, rowsOf, adapts: true },
  village: { scenes: VILLAGE_SCENES, columns: COLUMNS, rowsOf, adapts: true },
  goal: { scenes: GOAL_SCENES, columns: COLUMNS, rowsOf, adapts: true },
  why: { scenes: WHY_SCENES, columns: WHY_COLUMNS, rowsOf: whyRowsOf, adapts: false },
  rain: { scenes: RAIN_SCENES, columns: WHY_COLUMNS, rowsOf: whyRowsOf, adapts: false },
  sharp: { scenes: SHARP_SCENES, columns: WHY_COLUMNS, rowsOf: whyRowsOf, adapts: false },
};
export type Plan = (typeof PLANS)[keyof typeof PLANS];

export function headOf({ taken, screen, renderer, startLevel, startup, seconds }: Report) {
  const { total, parts } = startup;
  return [
    `ちいかわタウン 速さの測定 ${taken}`,
    `画面${screen} ${renderer} 開始の画質${startLevel} 所要${seconds.toFixed(0)}秒`,
    `起動 ${missesStartup(total) ? MISS : ""}${total.toFixed(1)}秒（目標${TARGETS.startup}秒）`,
    parts.map(([name, part]) => `${name}${part.toFixed(1)}`).join(" "),
    `${MISS}は目標未達 遅ms＝遅いほうの1コマ 画質は0が最良`,
  ];
}

export const textOf = ({ scenes, columns, rowsOf }: Plan, report: Report) =>
  [...headOf(report), ...report.notes, columns.join("\t"), ...rowsOf(scenes, report.results).map((row) => row.join("\t"))].join("\n");

// 画面の大きさを決める値。ブラウザの帯を除いた縦長の画面（390×664）に、縮めずに収まるようにする
export const ROW_PIXELS = 17;
export const HEAD_PIXELS = 130;
export const FOOT_PIXELS = 70;

/** 測る間だけ使う、進み具合の入れ物。seed だけを持って始まり、ページを閉じると消える。 */
export function memoryStorage(seed: Record<string, string | null> = {}): Storage {
  const data = new Map(Object.entries(seed).filter(([, value]) => value !== null));
  return {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
    clear: () => data.clear(),
  };
}
