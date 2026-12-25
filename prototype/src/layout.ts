// 道と散歩道の計算。見た目、走る車、住人、ミッション、地図が同じ値を使う。
// 座標は地面上の (x, z) で、-Z が北。
import type { Point } from "./movement.ts";

export type Side = "north" | "south" | "east" | "west";
/** half を省けるもの。エリアでは半分の広さ、道では半分の幅。 */
interface Halved { half?: number; [extra: string]: any }
/** 点の列と、始点から各点までの長さ。 */
export interface Line { points: Point[]; lengths: number[]; length: number }
export interface Node extends Point { id: string }
/** 分かれ目 from から to への道。half は、ROAD_WIDTH より広い道だけが持つ。 */
export interface Road { from: string; to: string; points: Point[]; half?: number }
/** 続いた線分と、それを囲む箱。from と to は、点の番号。 */
interface Span { from: number; to: number; left: number; right: number; top: number; bottom: number }

/** エリアの半分の幅。定義に half を書いていないエリアは、この広さになる。 */
export const HALF_SIZE = 30;
export const ROAD_WIDTH = 5;
/** 道の幅の半分。ROAD_WIDTH より広い道だけが half を持つ。 */
export const roadHalfOf = ({ half = ROAD_WIDTH / 2 }: Halved) => half;
/** となりのエリアへの通路の道の、幅の半分。町の車は通らないので、道どうしの決まりには使わない。 */
export const PASSAGE_ROAD_HALF = 4;
/** 町の車が走る線の、道の中心からのずれ。左右の車線の真ん中を走る。 */
export const LANE_OFFSET = ROAD_WIDTH / 4;
/** 道ばたに車を停める場所の、道の中心からの距離。車体（半径0.85m）が道にかからない。 */
export const PARKING_OFFSET = ROAD_WIDTH / 2 + 1.2;
/** 道をまたぐアーチや門の、中心から柱まで。 */
export const ARCH_HALF = ROAD_WIDTH / 2 + 0.8;
/** エリアの端から隣のエリアの端まで。広さを変えても、通路の長さは変えない。 */
export const PASSAGE_LENGTH = 20;
export const halfOf = ({ half = HALF_SIZE }: Halved) => half;
/** 草原の半分の幅。ほかの4つのエリアの2倍の広さがある。 */
export const TOWN_HALF = 60;
/** 広い草原でも遠くまで見えるよう、霧と町の車の出し入れの距離に掛ける倍率。 */
export const viewStretch = (half: number) => 1 + (half - HALF_SIZE) / 120;
/** 広い通路の道を、となりの町の端から町の道の幅へ戻すまでの長さ。 */
const PASSAGE_TAPER = 6;
/** となりのエリア area への通路の道の、点 p での幅の半分。p は area の中心からの位置。area の端で町の道の幅に戻り、中の置物にかからない。 */
export function passageHalfAt(area: Halved, p: Point) {
  const outside = (Math.max(Math.abs(p.x), Math.abs(p.z)) - halfOf(area)) / PASSAGE_TAPER;
  return ROAD_WIDTH / 2 + (PASSAGE_ROAD_HALF - ROAD_WIDTH / 2) * Math.max(0, Math.min(1, outside));
}
/** 隣り合うエリアの、中心どうしの間隔。 */
export const pitchBetween = (a: Halved, b: Halved) => halfOf(a) + PASSAGE_LENGTH + halfOf(b);
/** 草原から見た方角。gate は草原の出口の分かれ目、at は通路の中心線の位置（進む向きと直角の座標）。 */
export const SIDES: Record<Side, Point & { gate: string; at: number }> = {
  north: { x: 0, z: -1, gate: "B", at: 1 },
  south: { x: 0, z: 1, gate: "H", at: -1 },
  east: { x: 1, z: 0, gate: "F", at: 1 },
  west: { x: -1, z: 0, gate: "D", at: 1 },
};

/** 中心から side の向きへ along 進み、通路の中心線から lateral ずれた点。along が負なら反対側。 */
export const outward = (side: Side, along: number, lateral = 0): Point => {
  const { x, z, at } = SIDES[side];
  return { x: x * along + Math.abs(z) * (at + lateral), z: z * along + Math.abs(x) * (at + lateral) };
};

const SAMPLES = 40;

/** 2点を結ぶ曲がり道。bend は進行方向の左へふくらむ量。 */
function curve(a: Point, b: Point, bend: number): Point[] {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const left = { x: (b.z - a.z) / length, z: -(b.x - a.x) / length };
  const c = { x: (a.x + b.x) / 2 + left.x * bend * 2, z: (a.z + b.z) / 2 + left.z * bend * 2 };
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES;
    const mix = (p: number, q: number, r: number) => (1 - t) ** 2 * p + 2 * t * (1 - t) * q + t ** 2 * r;
    return { x: mix(a.x, c.x, b.x), z: mix(a.z, c.z, b.z) };
  });
}

/** 点の列に、始点からの長さを付ける。 */
export function polyline<Extra extends object = {}>(points: Point[], extra?: Extra): Line & Extra {
  const lengths = [0];
  for (let k = 1; k < points.length; k++) {
    lengths.push(lengths[k - 1] + Math.hypot(points[k].x - points[k - 1].x, points[k].z - points[k - 1].z));
  }
  return { points, lengths, length: lengths.at(-1), ...extra };
}

export function pointOn({ points, lengths }: Pick<Line, "points" | "lengths">, distance: number): Point {
  let k = 1;
  let last = points.length - 1;
  // 町を渡るバスの線は何千点もあり、端から数えると毎コマの負担になる
  while (k < last) {
    const middle = (k + last) >> 1;
    if (lengths[middle] < distance) k = middle + 1;
    else last = middle;
  }
  const a = points[k - 1];
  const b = points[k];
  const t = (distance - lengths[k - 1]) / (lengths[k] - lengths[k - 1]);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

export function headingOn(line: Line, distance: number) {
  const a = pointOn(line, Math.max(0, distance - 0.2));
  const b = pointOn(line, Math.min(line.length, distance + 0.2));
  return Math.atan2(b.x - a.x, b.z - a.z);
}

const SPAN_SEGMENTS = 8;
/** 点の列ごとの、続いた線分と、それを囲む箱。 */
const spansOf = new WeakMap<Point[], Span[]>();

function spans(points: Point[]) {
  if (!spansOf.has(points)) {
    spansOf.set(points, Array.from({ length: Math.ceil((points.length - 1) / SPAN_SEGMENTS) }, (_, k) => {
      const from = k * SPAN_SEGMENTS;
      const to = Math.min(points.length - 1, from + SPAN_SEGMENTS);
      const inside = points.slice(from, to + 1);
      const [xs, zs] = [inside.map(({ x }) => x), inside.map(({ z }) => z)];
      return { from, to, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...zs), bottom: Math.max(...zs) };
    }));
  }
  return spansOf.get(points);
}

/** least より近い所があれば、そこまでの距離の2乗を返す。 */
function nearer(p: Point, points: Point[], least: number) {
  // p にはいろいろな形の物が渡される。読むたびに形を調べ直すので、始めに1度だけ読む
  const px = p.x;
  const pz = p.z;
  for (const { from, to, left, right, top, bottom } of spans(points)) {
    const outX = Math.max(left - px, 0, px - right);
    const outZ = Math.max(top - pz, 0, pz - bottom);
    if (outX * outX + outZ * outZ >= least) continue;
    for (let i = from + 1; i <= to; i++) {
      const a = points[i - 1];
      const dx = points[i].x - a.x;
      const dz = points[i].z - a.z;
      const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)));
      const x = a.x + dx * t - px;
      const z = a.z + dz * t - pz;
      least = Math.min(least, x * x + z * z);
    }
  }
  return least;
}

/** 起動のときに、草や木を置く場所ごとに何万回も呼ぶ。points は、一度渡したら書き換えないこと。 */
export const distanceToLine = (p: Point, points: Point[]) => Math.sqrt(nearer(p, points, Infinity));

/**
 * 分かれ目と道のつながり。junctions は 名前: [x, z]、links は [from, to, ふくらみ, 広い道の幅の半分（省略可）] の並び。
 * どの分かれ目も2本以上の道につなぐこと。行き止まりがあると、走る車が引き返せない。
 */
export function createNetwork(junctions: Record<string, number[]>, links: (readonly [from: string, to: string, bend: number, half?: number])[]) {
  const nodes = Object.fromEntries(Object.entries(junctions).map(([id, [x, z]]) => [id, { id, x, z }]));
  return networkOf(nodes, links.map(([from, to, bend, half]) => ({ from, to, points: curve(nodes[from], nodes[to], bend), ...(half && { half }) })));
}

/** passages は走る車が通らない、よそのエリアへの通路の線。 */
export function networkOf(nodes: Record<string, Node>, roads: Road[], passages: Point[][] = []) {
  /** from から to へ向かう道の点の列。 */
  const roadBetween = (from: string, to: string) => {
    const road = roads.find((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from));
    return road.from === from ? road.points : [...road.points].reverse();
  };

  /** 道の途中の場所。t は道のり(0〜1)、left は進行方向の左へのずれ。 */
  const roadside = (from: string, to: string, t: number, left = 0) => {
    const line = polyline(roadBetween(from, to));
    const p = pointOn(line, line.length * t);
    const heading = headingOn(line, line.length * t);
    return { x: p.x + Math.cos(heading) * left, z: p.z - Math.sin(heading) * left, heading };
  };

  /** 道の真ん中の線までの距離。 */
  const lines = [...roads.map(({ points }) => points), ...passages];
  const distanceToRoad = (p: Point) => Math.sqrt(lines.reduce((least, points) => nearer(p, points, least), Infinity));

  // 起動で何万回も呼ぶので、道ごとの幅を全部の線で調べず、広い道だけを調べ直す
  const wide = roads.filter((road) => roadHalfOf(road) > ROAD_WIDTH / 2);
  /** 道の端までの距離。道の上は負。 */
  const roadGap = (p: Point) => wide.reduce(
    (gap, { points, half }) => Math.min(gap, Math.sqrt(nearer(p, points, (gap + half) ** 2)) - half),
    distanceToRoad(p) - ROAD_WIDTH / 2);

  return { nodes, roads, passages, roadBetween, roadside, distanceToRoad, roadGap };
}

export type RoadNetwork = ReturnType<typeof networkOf>;

/** 住人の散歩道。少しゆがんだ輪。 */
export const createCircuits = (loops: (Point & { rx: number; rz: number })[]) => loops.map(({ x, z, rx, rz }, i) => polyline(Array.from({ length: 73 }, (_, k) => {
  const angle = ((k % 72) / 72) * Math.PI * 2;
  const wobble = 1 + 0.05 * Math.sin(angle * 3 + i);
  return { x: x + Math.cos(angle) * rx * wobble, z: z + Math.sin(angle) * rz * wobble };
})));
