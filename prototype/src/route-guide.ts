// 道案内の進み方と、地図で選べる決まった場所。描画には依存しない。
import { ROAD_WIDTH } from "./layout.js";
import type { Point } from "./movement.ts";
import { doorsOf } from "./rooms.ts";
import { closestOn, type Router } from "./route.ts";

/** id は、地図で同じ行き先をもう一度選んだかを見分ける値。 */
export interface Destination { id?: string; label: string; point(): Point | null; stay?: boolean }
type Mode = "walk" | "car";
type News = "arrived" | "park" | "lost" | null;
export interface Place extends Point { id: string; kind: "shop" | "room" | "fishing"; label: string }

/** 着いたとみなす距離。車は扉や印のそばまで寄せられないので、道幅にする。 */
export const ARRIVE = { walk: 1.6, car: ROAD_WIDTH };
/** 案内の線からこれより離れたら、道を求め直す。 */
export const STRAY = ROAD_WIDTH;
// 動く相手は、少し動くたびに求め直すと線がちらつく
const TARGET_MOVED = 1.5;
// 車を降りる所から行き先が、これより遠ければ、着いたことにせず歩いてもらう
const PARK_GAP = ROAD_WIDTH * 2;
// 近い相手が入れ替わり続ける行き先でも、毎コマは求め直さない
const REPLAN_REST = 0.2;
// 近くで折り返す道の先へ、案内が飛ばないようにする
const LOOK_AHEAD = ROAD_WIDTH * 3;

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** 通り過ぎた分を線から落とし、残りの線と、そこからの離れ方を返す。 */
function advance(points: Point[], p: Point) {
  let best = { gap: between(p, points[0]), index: 1, at: points[0] };
  let walked = 0;
  for (let i = 1; i < points.length && walked <= LOOK_AHEAD; i++) {
    const at = closestOn(p, points[i - 1], points[i]);
    const gap = between(p, at);
    if (gap <= best.gap) best = { gap, index: i, at };
    walked += between(points[i - 1], points[i]);
  }
  return { gap: best.gap, points: [{ x: best.at.x, z: best.at.z }, ...points.slice(best.index)] };
}

/**
 * 行き先は { label, point(), stay? }。point は今の場所を返し、行き先が無くなったら null。
 * stay: true は依頼の行き先のように次々替わるもので、着いても案内をやめない。
 */
export class Guidance {
  router: Pick<Router, "route">;
  destination: Destination | null;
  /** 画面に出す残りの道。案内していない間と、着いている間は null。 */
  points: Point[] | null;
  goal: Point | null;
  planned: { mode: Mode; target: Point; gap: number } | null;
  /** 車を降りる所まで来たことを、もう伝えた。 */
  parked: boolean;
  rest: number;

  constructor(router: Pick<Router, "route">) {
    this.router = router;
    this.stop();
  }

  start(destination: Destination) {
    this.stop();
    this.destination = destination;
  }

  stop() {
    this.destination = null;
    this.points = null;
    this.goal = null;
    this.planned = null;
    this.parked = false;
    this.rest = 0;
  }

  /**
   * player は { x, z, driving }。起きたことを返す。
   * "arrived" は着いた、"park" は車で行ける所まで来た、"lost" は行き先が無くなった。
   */
  update(player: Point & { driving?: boolean }, dt = REPLAN_REST): News {
    if (!this.destination) return null;
    const target = this.destination.point();
    if (!target) {
      this.stop();
      return "lost";
    }
    this.goal = { x: target.x, z: target.z };
    const mode: Mode = player.driving ? "car" : "walk";
    if (between(player, target) <= ARRIVE[mode]) return this.arrive();
    let next = this.points && advance(this.points, player);
    this.rest -= dt;
    const stale = next && (next.gap > STRAY || mode !== this.planned.mode || between(target, this.planned.target) > TARGET_MOVED);
    if (!next || (stale && this.rest <= 0)) {
      this.rest = REPLAN_REST;
      const found = this.router.route(player, target, { road: player.driving });
      if (!found) {
        this.stop();
        return "lost";
      }
      this.planned = { mode, target: this.goal, gap: found.gap };
      next = advance(found.points, player);
    }
    this.points = next.points;
    if (!player.driving) {
      this.parked = false;
      return null;
    }
    const end = this.points.at(-1);
    if (this.parked || between(player, end) > ARRIVE.car) return null;
    if (this.planned.gap <= PARK_GAP) return this.arrive();
    this.parked = true;
    return "park";
  }

  arrive(): News {
    if (this.destination.stay) {
      const first = this.points !== null;
      this.points = null;
      return first ? "arrived" : null;
    }
    this.stop();
    return "arrived";
  }
}

/**
 * いつも同じ所にある行き先 { id, kind, label, x, z }。kind は shop、room、fishing。
 * areas は world.js のエリア。
 */
export function placesIn(areas): Place[] {
  const places: Place[] = [];
  const add = (kind: Place["kind"], label: string, { x, z }: Point) => places.push({ id: `${kind}:${places.length}`, kind, label, x, z });
  for (const { shop, notice } of areas) {
    if (shop) add("shop", "お店", shop);
    if (notice) add("shop", "けいじばん", notice);
  }
  for (const { room, x, z } of doorsOf(areas)) add(room.id === "bookshop" || room.counter ? "shop" : "room", room.name, { x, z });
  for (const { name, center, ponds = [], sea } of areas) {
    for (const pond of ponds) add("fishing", `${name}の池`, { x: pond.x + pond.rx + 0.5, z: pond.z });
    if (sea) add("fishing", `${name}の桟橋`, { x: center.x + sea.pier.x, z: center.z + sea.pier.to - 1 });
  }
  return places;
}
