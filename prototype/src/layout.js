// 道と散歩道の計算。見た目、走る車、住人、ミッション、地図が同じ値を使う。
// 座標は地面上の (x, z) で、-Z が北。

/** エリアの半分の幅。定義に half を書いていないエリアは、この広さになる。 */
export const HALF_SIZE = 30;
export const ROAD_WIDTH = 5;
/** 町の車が走る線の、道の中心からのずれ。左右の車線の真ん中を走る。 */
export const LANE_OFFSET = ROAD_WIDTH / 4;
/** 道ばたに車を停める場所の、道の中心からの距離。車体（半径0.85m）が道にかからない。 */
export const PARKING_OFFSET = ROAD_WIDTH / 2 + 1.2;
/** 道をまたぐアーチや門の、中心から柱まで。 */
export const ARCH_HALF = ROAD_WIDTH / 2 + 0.8;
/** エリアの端から隣のエリアの端まで。広さを変えても、通路の長さは変えない。 */
export const PASSAGE_LENGTH = 20;
export const halfOf = ({ half = HALF_SIZE }) => half;
// 広さを決めるまで、草原だけを試しに広げられる。URL の #town= に書く一辺の長さと、半分の幅
const TRIAL_HALVES = { 120: 60, 160: 80 };
export const trialHalf = (hash = "") => TRIAL_HALVES[new URLSearchParams(hash.slice(1)).get("town")] ?? HALF_SIZE;
/** 草原の半分の幅。main.js を変えずに済むよう、読み込むときに URL を見る。Node のテストには location がない。 */
export const TOWN_HALF = trialHalf(globalThis.location?.hash);
/** 広い草原でも遠くまで見えるよう、霧と町の車の出し入れの距離に掛ける倍率。 */
export const viewStretch = (half) => 1 + (half - HALF_SIZE) / 120;
/** 隣り合うエリアの、中心どうしの間隔。 */
export const pitchBetween = (a, b) => halfOf(a) + PASSAGE_LENGTH + halfOf(b);
/** 草原から見た方角。gate は草原の出口の分かれ目、at は通路の中心線の位置（進む向きと直角の座標）。 */
export const SIDES = {
  north: { x: 0, z: -1, gate: "B", at: 1 },
  south: { x: 0, z: 1, gate: "H", at: -1 },
  east: { x: 1, z: 0, gate: "F", at: 1 },
  west: { x: -1, z: 0, gate: "D", at: 1 },
};

/** 中心から side の向きへ along 進み、通路の中心線から lateral ずれた点。along が負なら反対側。 */
export const outward = (side, along, lateral = 0) => {
  const { x, z, at } = SIDES[side];
  return { x: x * along + Math.abs(z) * (at + lateral), z: z * along + Math.abs(x) * (at + lateral) };
};

const SAMPLES = 40;

/** 2点を結ぶ曲がり道。bend は進行方向の左へふくらむ量。 */
function curve(a, b, bend) {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const left = { x: (b.z - a.z) / length, z: -(b.x - a.x) / length };
  const c = { x: (a.x + b.x) / 2 + left.x * bend * 2, z: (a.z + b.z) / 2 + left.z * bend * 2 };
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES;
    const mix = (p, q, r) => (1 - t) ** 2 * p + 2 * t * (1 - t) * q + t ** 2 * r;
    return { x: mix(a.x, c.x, b.x), z: mix(a.z, c.z, b.z) };
  });
}

/** 点の列に、始点からの長さを付ける。 */
export function polyline(points, extra) {
  const lengths = [0];
  for (let k = 1; k < points.length; k++) {
    lengths.push(lengths[k - 1] + Math.hypot(points[k].x - points[k - 1].x, points[k].z - points[k - 1].z));
  }
  return { points, lengths, length: lengths.at(-1), ...extra };
}

export function pointOn({ points, lengths }, distance) {
  let k = 1;
  while (k < points.length - 1 && lengths[k] < distance) k++;
  const a = points[k - 1];
  const b = points[k];
  const t = (distance - lengths[k - 1]) / (lengths[k] - lengths[k - 1]);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

export function headingOn(line, distance) {
  const a = pointOn(line, Math.max(0, distance - 0.2));
  const b = pointOn(line, Math.min(line.length, distance + 0.2));
  return Math.atan2(b.x - a.x, b.z - a.z);
}

function distanceToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

export const distanceToLine = (p, points) =>
  Math.min(...points.slice(1).map((b, i) => distanceToSegment(p, points[i], b)));

/**
 * 分かれ目と道のつながり。junctions は 名前: [x, z]、links は [from, to, ふくらみ] の並び。
 * どの分かれ目も2本以上の道につなぐこと。行き止まりがあると、走る車が引き返せない。
 */
export function createNetwork(junctions, links) {
  const nodes = Object.fromEntries(Object.entries(junctions).map(([id, [x, z]]) => [id, { id, x, z }]));
  return networkOf(nodes, links.map(([from, to, bend]) => ({ from, to, points: curve(nodes[from], nodes[to], bend) })));
}

/** passages は走る車が通らない、よそのエリアへの通路の線。 */
export function networkOf(nodes, roads, passages = []) {
  /** from から to へ向かう道の点の列。 */
  const roadBetween = (from, to) => {
    const road = roads.find((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from));
    return road.from === from ? road.points : [...road.points].reverse();
  };

  /** 道の途中の場所。t は道のり(0〜1)、left は進行方向の左へのずれ。 */
  const roadside = (from, to, t, left = 0) => {
    const line = polyline(roadBetween(from, to));
    const p = pointOn(line, line.length * t);
    const heading = headingOn(line, line.length * t);
    return { x: p.x + Math.cos(heading) * left, z: p.z - Math.sin(heading) * left, heading };
  };

  /** 道の真ん中の線までの距離。 */
  const distanceToRoad = (p) => Math.min(...[...roads.map(({ points }) => points), ...passages].map((points) => distanceToLine(p, points)));

  return { nodes, roads, passages, roadBetween, roadside, distanceToRoad };
}

/** 住人の散歩道。少しゆがんだ輪。 */
export const createCircuits = (loops) => loops.map(({ x, z, rx, rz }, i) => polyline(Array.from({ length: 73 }, (_, k) => {
  const angle = ((k % 72) / 72) * Math.PI * 2;
  const wobble = 1 + 0.05 * Math.sin(angle * 3 + i);
  return { x: x + Math.cos(angle) * rx * wobble, z: z + Math.sin(angle) * rz * wobble };
})));
