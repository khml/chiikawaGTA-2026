// 釣りの場所と、浮きが沈んでから引くまでの決まり。描画は扱わない。

import { halfOf } from "./layout.js";
import type { Point } from "./movement.ts";
import { LANDINGS, riverFlows } from "./river.ts";

/** place は図鑑の場所の名前。省くと草原の池と同じ。 */
interface Pond extends Point { rx: number; rz: number; place?: "tarn" }
interface Coast { center: Point; sea: { shoreAt(x: number): number; pier: { x: number; half: number; to: number } } }
interface FishingArea extends Partial<Coast> { id?: string; center: Point; half?: number; ponds?: Pond[] }
/** 釣れる場所。float は、浮きを浮かべる所。 */
export interface FishingSpot { place: "pond" | "tarn" | "sea" | "pier" | "river"; gap: number; float: Point }

// 岸からこの距離までなら、竿を出せる
const REACH = 1.4;
// 当たり判定の円のすき間では水ぎわより内側に立てるので、少しまでは岸とみなす
const OVERLAP = 0.5;
const WET = 0.25;

/** 楕円の池の縁までの距離（内側は負）と、縁より内側の浮きの位置。 */
function pondSpot({ x, z }: Point, pond: Pond): FishingSpot | null {
  const [dx, dz] = [x - pond.x, z - pond.z];
  const scale = Math.hypot(dx / pond.rx, dz / pond.rz);
  if (!scale) return null;
  const gap = Math.hypot(dx, dz) * (1 - 1 / scale);
  if (gap < -OVERLAP || gap > REACH) return null;
  return { place: pond.place ?? "pond", gap: Math.max(0, gap), float: { x: pond.x + (dx * 0.62) / scale, z: pond.z + (dz * 0.62) / scale } };
}

function seaSpot(position: Point, { center, sea: { shoreAt, pier } }: Coast): FishingSpot | null {
  const x = position.x - center.x;
  const z = position.z - center.z;
  if (Math.abs(x) > 25) return null;
  const world = (fx: number, fz: number) => ({ x: fx + center.x, z: fz + center.z });
  if (Math.abs(x - pier.x) <= pier.half + 0.2 && z > shoreAt(x) && z <= pier.to + 0.3) {
    const side = x < pier.x ? -1 : 1;
    const float = z > pier.to - 1.5 ? world(x, pier.to + 1.5) : world(pier.x + side * (pier.half + 1.4), z);
    return { place: "pier", gap: Math.max(0, pier.half - Math.abs(x - pier.x)), float };
  }
  const gap = shoreAt(x) - z;
  if (gap < -WET || gap > REACH) return null;
  return { place: "sea", gap: Math.max(0, gap), float: world(x, shoreAt(x) + 1.8) };
}

// 舟を借りる所（船着き場の真ん中）に立つ人には出さず、舟に乗る案内を奪わない
const BANK_REACH = 0.8;

/** 船着き場の、桟橋の脇の釣り場。脇は、立てる方を選ぶ（海辺だけは北側が茂みに近い）。 */
export const BANKS = LANDINGS.map(({ id, from, to }) => {
  const side = id === "beach" ? 1 : -1;
  return { x: from.x + Math.sign(from.x - to.x) * 1.2, z: from.z + side * 1.1, float: { x: to.x, z: to.z + side * 1.6 } };
});

function bankSpot({ x, z }: Point): FishingSpot | null {
  const bank = BANKS.find((b) => Math.hypot(b.x - x, b.z - z) <= BANK_REACH);
  return bank ? { place: "river", gap: Math.hypot(bank.x - x, bank.z - z), float: bank.float } : null;
}

/** そこから釣れる場所 { place, gap, float }。なければ null。areas は world.js のエリア。 */
export function fishingSpot(position: Point, areas: FishingArea[]) {
  const bank = riverFlows(areas as { id: string }[]) ? bankSpot(position) : null;
  if (bank) return bank;
  for (const area of areas) {
    for (const pond of area.ponds ?? []) {
      const spot = pondSpot(position, pond);
      if (spot) return spot;
    }
    if (area.sea && Math.abs(position.x - area.center.x) <= halfOf(area) && Math.abs(position.z - area.center.z) <= halfOf(area)) {
      return seaSpot(position, area as Coast);
    }
  }
  return null;
}

export const WAIT_SECONDS = [2, 4.5];
// スマートフォンで、浮きを見てから指を動かしても間に合う長さ
export const BITE_SECONDS = 1.5;
export const PULL_SECONDS = 0.6;

/** 竿を出している間の進み方。phase は "waiting"、"bite"、"pulling"。 */
export class Angling {
  random: () => number;
  phase: "waiting" | "bite" | "pulling";
  /** 次に変わるまでの秒数。 */
  left: number;

  constructor(random = Math.random) {
    this.random = random;
    this.cast();
  }

  cast() {
    const [min, max] = WAIT_SECONDS;
    this.phase = "waiting";
    this.left = min + (max - min) * this.random();
  }

  /** 引く。沈む前に引くと待ち直しになる。押し続けるほど釣れなくなるので、連打では得をしない。 */
  pull() {
    if (this.phase === "pulling") return null;
    if (this.phase === "waiting") {
      this.cast();
      return "early";
    }
    this.phase = "pulling";
    this.left = PULL_SECONDS;
    return "hooked";
  }

  /** "bite"、"escaped"（浮きは投げ直す）、"caught"、null のどれかを返す。 */
  update(dt: number) {
    this.left -= dt;
    if (this.left > 0) return null;
    if (this.phase === "waiting") {
      this.phase = "bite";
      this.left = BITE_SECONDS;
      return "bite";
    }
    if (this.phase === "pulling") return "caught";
    this.cast();
    return "escaped";
  }
}
