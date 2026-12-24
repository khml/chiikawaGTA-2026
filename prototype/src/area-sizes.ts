// 町ごとの広さ。町を1つ広げるときは、SIZES の1行を変える。川、船着き場、依頼の時間、となりの町の位置が付いてくる。
import { HALF_SIZE, PASSAGE_LENGTH, TOWN_HALF } from "./layout.ts";
import type { Point } from "./movement.ts";

export type TownId = "meadow" | "field" | "mountain" | "forest" | "village" | "beach" | "festival";
/** 町の、半分の幅。 */
export type Sizes = Record<TownId, number>;

/** 町をまたぐ依頼の時間を決めたときの広さ。時間を道のりに合わせる基準なので、町を広げても変えない。 */
export const BASE: Sizes = {
  meadow: TOWN_HALF, field: HALF_SIZE, mountain: 45, forest: HALF_SIZE, village: HALF_SIZE, beach: HALF_SIZE, festival: HALF_SIZE,
};
/** 2.6で目指す広さ。 */
export const GOAL: Sizes = { ...BASE, field: 45, forest: 60, village: 45, beach: 60, festival: 45 };

declare const WIDE_TOWNS: boolean;
/** 広さを試す版か。環境変数 WIDE_TOWNS=1 で作る。ビルドでは build.mjs が値を埋め込む。 */
export const TRIAL = typeof WIDE_TOWNS === "undefined" ? globalThis.process?.env.WIDE_TOWNS === "1" : WIDE_TOWNS;

/** いまの広さ。里は森より後に広げる。先に広げると、草原との間に川の通る幅が残らない。 */
export const SIZES: Sizes = TRIAL ? GOAL : { ...BASE, beach: GOAL.beach, festival: GOAL.festival, field: GOAL.field, forest: GOAL.forest, village: GOAL.village };

export interface Seat extends Point { half: number }
/** 町の中心と広さ。world.ts がつなぎ方から決める位置と同じになる。川は世界を作る前に引くので、ここで先に決める。 */
export function seatsOf(sizes: Sizes): Record<TownId, Seat> {
  const pitch = (a: TownId, b: TownId) => sizes[a] + PASSAGE_LENGTH + sizes[b];
  const forest = -pitch("meadow", "forest");
  const field = -pitch("meadow", "field");
  const seat = (id: TownId, x: number, z: number): Seat => ({ x, z, half: sizes[id] });
  return {
    meadow: seat("meadow", 0, 0),
    field: seat("field", 0, field),
    mountain: seat("mountain", 0, field - pitch("field", "mountain")),
    forest: seat("forest", forest, 0),
    village: seat("village", forest, -pitch("forest", "village")),
    beach: seat("beach", 0, pitch("meadow", "beach")),
    festival: seat("festival", pitch("meadow", "festival"), 0),
  };
}

/** 草原から遠いほうへ、つなぎ元をたどる。 */
const LEADS: Record<TownId, TownId[]> = {
  meadow: [], field: ["field"], mountain: ["field", "mountain"], forest: ["forest"], village: ["forest", "village"], beach: ["beach"], festival: ["festival"],
};
const isTown = (id: string): id is TownId => id in LEADS;

/** 町の中心から中心まで、つなぎ元をたどる道のり。 */
function legOf(sizes: Sizes, from: TownId, to: TownId) {
  const seats = seatsOf(sizes);
  const shared = LEADS[from].filter((id) => LEADS[to].includes(id));
  const away = (id: TownId) => {
    const line = ["meadow" as TownId, ...LEADS[id]].slice(shared.length);
    return line.slice(1).reduce((sum, next, i) => sum + Math.hypot(seats[next].x - seats[line[i]].x, seats[next].z - seats[line[i]].z), 0);
  };
  return away(from) + away(to);
}

/** stops の町を順に回る依頼の、秒数や報酬。BASE の広さで決めた value を、道のりが延びた割合だけ増やす。時間を計らない依頼（秒数なし）はそのまま。 */
export function byDistance(value: number | undefined, stops: string[], sizes = SIZES) {
  const towns = stops.filter(isTown);
  const total = (of: Sizes) => towns.slice(1).reduce((sum, to, i) => sum + legOf(of, towns[i], to), 0);
  const before = total(BASE);
  return value && before ? Math.round((value * total(sizes)) / before / 5) * 5 : value;
}
