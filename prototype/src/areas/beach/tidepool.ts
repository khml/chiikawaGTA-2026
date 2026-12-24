// 潮だまりの生き物と、そっと近づいて見つける決まり。捕まえない。描画は扱わない。
import type { Creature } from "../../creatures.ts";
import type { Point } from "../../movement.ts";

/** 図鑑の一覧に足す形。kind と place は、図鑑の側の名前の表にも足す。 */
export type TideCreature = Omit<Creature, "kind" | "place"> & { kind: "tide"; place: "tidepool" };
export const TIDE_KIND = { tide: "いそ" };
export const TIDE_PLACE = { tidepool: "岬の潮だまり" };

const tide = (id: string, name: string, time: Creature["time"], hint: string, shape: string, main: string, sub: string): TideCreature =>
  ({ id, kind: "tide", name, place: "tidepool", time, hint, look: { shape, main, sub } });

export const TIDE_CREATURES = [
  tide("hitode", "ほしがたヒトデ", "any", "岩の上で、ぺたりと休む", "star", "#f08a5d", "#ffd9a0"),
  tide("ginchaku", "ゆらゆらイソギンチャク", "any", "花のような手をゆらす", "anemone", "#e87fa8", "#ffc2d8"),
  tide("yadokari", "ひっこしヤドカリ", "day", "背中の家を、ときどき替える", "hermit", "#d9a86c", "#e8705f"),
  tide("kani", "いわかげガニ", "any", "横歩きで、石のかげへ", "crab", "#e5604a", "#ffd0b5"),
  tide("umiushi", "にじいろウミウシ", "day", "ゆっくり、ひらひら進む", "slug", "#6f9be0", "#ffe27a"),
  tide("uni", "ほしぞらウニ", "night", "夜に、とげの先が光る", "urchin", "#5a4a7a", "#c9e8ff"),
];

export const tideOf = (id: string) => TIDE_CREATURES.find((c) => c.id === id);

/** これより速いと、走っているとみなす。歩く速さ（0.9）より少し上。 */
export const SNEAK_SPEED = 1.15;
/** 池の縁からこの距離より近くで走ると隠れる。 */
export const SCARE_REACH = 3;
/** 車は大きな音がするので、遠くからでも隠れる。 */
export const CAR_REACH = 8;
export const WATCH_REACH = 1.1;
export const STILL_SPEED = 0.12;
export const STILL_SECONDS = 1.5;
export const HIDE_SECONDS = 4;
// 1回見つけたら、ここまで離れるまで次を出さない。立ったままで図鑑が埋まらないようにする
export const REARM_REACH = 3.5;

export interface Watcher extends Point { speed: number; driving?: boolean; flying?: boolean }
export type TideEvent = { type: "found"; id: string; pool: number } | { type: "hidden"; pool: number };
interface Pool extends Point { r: number; creatures: string[] }

export class TidePools {
  pools: Pool[];
  private states: { hidden: number; still: number; seen: boolean }[];

  constructor(pools: Pool[]) {
    this.pools = pools;
    this.states = pools.map(() => ({ hidden: 0, still: 0, seen: false }));
  }

  isHidden(pool: number) {
    return this.states[pool].hidden > 0;
  }

  /** night は夜の深さ（0〜1）、found は見つけた id の集まり。起きたことを1つ返す。 */
  update(dt: number, watcher: Watcher, night: number, found: Set<string>, random = Math.random): TideEvent | null {
    let event: TideEvent | null = null;
    const time = night < 0.5 ? "day" : "night";
    this.pools.forEach((pool, i) => {
      const state = this.states[i];
      const gap = Math.hypot(watcher.x - pool.x, watcher.z - pool.z) - pool.r;
      const scared = watcher.driving ? gap < CAR_REACH : gap < SCARE_REACH && watcher.speed > SNEAK_SPEED;
      if (scared) {
        if (!state.hidden) event ??= { type: "hidden", pool: i };
        state.hidden = HIDE_SECONDS;
      } else state.hidden = Math.max(0, state.hidden - dt);
      if (gap > REARM_REACH) state.seen = false;

      const watching = gap < WATCH_REACH && !state.hidden && !state.seen && !watcher.driving && !watcher.flying
        && watcher.speed <= STILL_SPEED;
      state.still = watching ? state.still + dt : 0;
      if (state.still < STILL_SECONDS) return;
      const here = pool.creatures.filter((id) => ["any", time].includes(tideOf(id).time));
      const id = here.find((c) => !found.has(c)) ?? here[Math.floor(random() * here.length)];
      if (!id) return;
      state.still = 0;
      state.seen = true;
      event = { type: "found", id, pool: i };
    });
    return event;
  }
}
