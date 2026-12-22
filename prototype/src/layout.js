// 草原の町の地形。見た目、走る車、住人、ミッション、地図が同じ値を使う。
// 座標は地面上の (x, z)。最初の画面では -Z が奥になる。

export const HALF_SIZE = 30;
export const ROAD_WIDTH = 3.8;

/** 道の分かれ目。 */
export const NODES = Object.fromEntries(Object.entries({
  A: [-19, -17], B: [1, -21], C: [20, -17],
  D: [-21, 1], E: [5, 1], F: [21, 1],
  G: [-18, 19], H: [-1, 20], I: [19, 19],
}).map(([id, [x, z]]) => [id, { id, x, z }]));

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

// どの分かれ目も2本以上の道につながる。行き止まりがあると、走る車が引き返せない
export const ROADS = [
  ["A", "B", 1.6], ["B", "C", 1.4], ["C", "F", 1.2], ["F", "I", 1.4], ["I", "H", 1.3], ["H", "G", -1.5],
  ["G", "D", 1.4], ["D", "A", 1.3], ["B", "E", 1.5], ["E", "F", 1.1], ["E", "H", -1.3],
].map(([from, to, bend]) => ({ from, to, points: curve(NODES[from], NODES[to], bend) }));

/** from から to へ向かう道の点の列。 */
export function roadBetween(from, to) {
  const road = ROADS.find((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from));
  return road.from === from ? road.points : [...road.points].reverse();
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

/** 道の途中の場所。t は道のり(0〜1)、left は進行方向の左へのずれ。 */
export function roadside(from, to, t, left = 0) {
  const line = polyline(roadBetween(from, to));
  const p = pointOn(line, line.length * t);
  const heading = headingOn(line, line.length * t);
  return { x: p.x + Math.cos(heading) * left, z: p.z - Math.sin(heading) * left, heading };
}

function distanceToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

export const distanceToLine = (p, points) =>
  Math.min(...points.slice(1).map((b, i) => distanceToSegment(p, points[i], b)));

/** 道の真ん中の線までの距離。 */
export const distanceToRoad = (p) => Math.min(...ROADS.map(({ points }) => distanceToLine(p, points)));

/** 住人の散歩道。道路を渡らない、少しゆがんだ輪。 */
export const CIRCUITS = [
  { x: 11, z: 10.5, rx: 4.6, rz: 4.3 },
  { x: -10.5, z: 10.9, rx: 5.8, rz: 4.5 },
  { x: -9, z: -8.6, rx: 5.4, rz: 5 },
  { x: 12.4, z: -9.6, rx: 4.2, rz: 4 },
].map(({ x, z, rx, rz }, i) => polyline(Array.from({ length: 73 }, (_, k) => {
  const angle = ((k % 72) / 72) * Math.PI * 2;
  const wobble = 1 + 0.05 * Math.sin(angle * 3 + i);
  return { x: x + Math.cos(angle) * rx * wobble, z: z + Math.sin(angle) * rz * wobble };
})));

/** 乗れる車を停めておく場所。 */
export const PARKING = [
  roadside("E", "B", 0.24, 3.1), roadside("H", "E", 0.42, 3.1), roadside("E", "F", 0.36, -3.1),
];

// お店の入口の前。買い物ができる場所
export const SHOP = { x: -6.5, z: 1.4, r: 1.2 };
