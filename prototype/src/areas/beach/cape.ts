// 広げた海辺の岬、潮だまり、海の家の座標の表。中心が原点で、海は南（+Z）。
// 波打ち際の式は引数で受け取る。area.ts を読み込むと、area.ts がこの表を使うときに輪になる。
import { SIZES } from "../../area-sizes.ts";
import { PARKING_OFFSET } from "../../layout.ts";
import type { Point } from "../../movement.ts";

type Shore = (x: number) => number;

/** 広げた海辺の半分の幅（m）。 */
export const WIDE_HALF = SIZES.beach;

/** いまの波打ち際から南へ張り出す長さ。[x, m]。浮き輪の泳ぐ所を変えないよう、x=-30 より東は 0。 */
export const BULGE: readonly (readonly [number, number])[] = [
  [-57, 0], [-52, 12], [-49, 24], [-45, 28], [-41, 26], [-37, 16], [-33, 4], [-30, 0],
];

export function bulgeAt(x: number) {
  const next = BULGE.findIndex(([bx]) => bx >= x);
  if (next <= 0) return 0;
  const [[x0, d0], [x1, d1]] = [BULGE[next - 1], BULGE[next]];
  return d0 + ((d1 - d0) * (x - x0)) / (x1 - x0);
}

/** 岬をふくめた波打ち際。 */
export const coastAt = (shoreAt: Shore, x: number) => shoreAt(x) + bulgeAt(x);

/** from から to まで、波打ち際に沿って spacing（m）おきの点と、海の向き。 */
export function alongCoast(shoreAt: Shore, from: number, to: number, spacing: number) {
  const at = (x: number) => ({ x, z: coastAt(shoreAt, x) });
  const points: (Point & { out: Point })[] = [];
  const push = (p: Point) => {
    const slope = (coastAt(shoreAt, p.x + 0.05) - coastAt(shoreAt, p.x - 0.05)) / 0.1;
    const length = Math.hypot(slope, 1);
    points.push({ ...p, out: { x: -slope / length, z: 1 / length } });
  };
  let last = at(from);
  let walked = spacing;
  for (let i = 0; from + i * 0.05 <= to + 1e-9; i++) {
    const p = at(from + i * 0.05);
    walked += Math.hypot(p.x - last.x, p.z - last.z);
    last = p;
    if (walked < spacing) continue;
    walked = 0;
    push(p);
  }
  push(at(to));
  return points;
}

/** 広げた所の海の壁。水の印を付けないので、だれも通さない。張り出しが急なので、x ではなく長さで並べる。 */
export const coastWalls = (shoreAt: Shore) => ([[-WIDE_HALF, -30], [30, WIDE_HALF]] as const)
  .flatMap(([from, to]) => alongCoast(shoreAt, from, to, 0.9))
  .map(({ x, z, out }) => ({ x: x + out.x * 0.9, z: z + out.z * 0.9, r: 0.9 }));

/** 岬の柵の杭。歩く子は壁で波打ち際に止まるので、杭は当たり判定を持たない。 */
export const fencePosts = (shoreAt: Shore) => alongCoast(shoreAt, -55, -31, 1.5);

/** 道の端から岬の先まで歩く道。 */
export const TRAIL: readonly Point[] = [
  { x: -40, z: 4 }, { x: -40, z: 14 }, { x: -42, z: 24 }, { x: -43.5, z: 33 }, { x: -44, z: 40 },
];
/** 岬の先の、海を見渡す所。 */
export const TIP: Point = TRAIL[TRAIL.length - 1];

export const ROCKS = [
  { x: -52, z: 21, r: 1 }, { x: -50, z: 29.5, r: 0.9 }, { x: -48.5, z: 37.5, r: 0.8 }, { x: -39.3, z: 36, r: 0.9 },
  { x: -36.2, z: 23.5, r: 0.8 }, { x: -33.8, z: 16.2, r: 0.8 }, { x: -47, z: 18, r: 0.7 },
];

/** 潮だまり。浅いので当たり判定は持たない。creatures は、そこにいる生き物の id。 */
export const POOLS = [
  { x: -47.5, z: 31, r: 1.5, creatures: ["hitode", "umiushi", "uni"] },
  { x: -38.8, z: 28.5, r: 1.5, creatures: ["ginchaku", "yadokari"] },
  { x: -48.5, z: 23, r: 1.4, creatures: ["kani", "hitode"] },
  { x: -36.8, z: 17.5, r: 1.4, creatures: ["yadokari", "kani", "ginchaku"] },
];

/** 海沿いの道に足す分かれ目。southwest、northwest、southeast、northeast は、いまの分かれ目。 */
export const ROAD_NODES = { capegate: [-40, 2], farwest: [-46, -18], eastshore: [42, 3], fareast: [44, -18] };
export const ROAD_LINKS: [from: string, to: string, bend: number][] = [
  ["southwest", "capegate", 0.8], ["capegate", "farwest", 1.2], ["farwest", "northwest", 1.2],
  ["southeast", "eastshore", -0.8], ["eastshore", "fareast", -1.2], ["fareast", "northeast", -1.2],
];

/** network.roadside に渡す [from, to, t, left]。どちらも道の海側に停める。 */
export const PARKING = [
  ["southwest", "capegate", 0.8, PARKING_OFFSET],
  ["southeast", "eastshore", 0.8, -PARKING_OFFSET],
] as const;

/**
 * createCircuits に足す、住人の散歩道。岬の付け根、東の浜、北の林。
 * 町の散歩道が5本だと、空いている姿も5種類なので、同じ道の2人が同じ姿になる。
 */
export const STROLLS = [{ x: -43, z: 12, rx: 3.2, rz: 4 }, { x: 38, z: 11.5, rx: 5.5, rz: 2.2 }, { x: 24, z: -46, rx: 5, rz: 3 }];

/** 海の家の食べ物の台。いまの海の家の東に足す。店は北（道の側）を向く。 */
export const STALL = { x: 22.4, z: 9.4, r: 0.8, face: Math.PI };
/** 台の前の、注文する所。 */
export const ORDER: Point = { x: 22.4, z: 8 };
/** 海を向くいす。先頭が操作中の子。 */
export const SEATS: readonly Point[] = [{ x: 24, z: 12.8 }, { x: 25.2, z: 12.8 }, { x: 22.8, z: 12.8 }, { x: 26.4, z: 12.8 }];
export const SEAT_RADIUS = 0.35;
/** 立ったあとの場所。いすの後ろ。 */
export const standSpotOf = ({ x, z }: Point): Point => ({ x, z: z - 1.1 });
