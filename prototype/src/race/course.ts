// 周回するコースの形。描画に依存しない。向き0は+Z方向で、増えると左へ曲がる（町の走りと同じ約束）。
export interface Point { x: number; z: number }
export interface CourseDef {
  id: string; name: string;
  /** 中心線が通る点。最後の点から最初の点へ戻る。 */
  points: [number, number][];
  /** 道の幅の半分。 */
  half: number;
  /** スタートの線の位置。中心線の始めからの距離。 */
  start: number;
  /** ジャンプ台の位置。中心線の始めからの距離。 */
  jumps?: number[];
}
export interface Place extends Point { heading: number }
export interface Located { s: number; side: number }
export interface Course extends CourseDef {
  length: number;
  at(s: number, side?: number): Place;
  /** いちばん近い中心線の上の距離と、左を正とする横のずれ。 */
  locate(x: number, z: number): Located;
}

const STEPS = 40;

const catmull = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export const wrap = (value: number, length: number) => ((value % length) + length) % length;

export function createCourse(def: CourseDef): Course {
  const { points } = def;
  const n = points.length;
  const line: Point[] = points.flatMap((_, i) => {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
    return Array.from({ length: STEPS }, (__, j) =>
      ({ x: catmull(a[0], b[0], c[0], d[0], j / STEPS), z: catmull(a[1], b[1], c[1], d[1], j / STEPS) }));
  });
  const next = (i: number) => line[(i + 1) % line.length];
  const along = [0];
  for (let i = 0; i < line.length; i++) along.push(along[i] + Math.hypot(next(i).x - line[i].x, next(i).z - line[i].z));
  const length = along[line.length];

  const at = (s: number, side = 0): Place => {
    const d = wrap(s, length);
    let low = 0, high = line.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (along[middle] <= d) low = middle;
      else high = middle - 1;
    }
    const a = line[low], b = next(low);
    const t = (d - along[low]) / (along[low + 1] - along[low]);
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    return { x: a.x + (b.x - a.x) * t + Math.cos(heading) * side, z: a.z + (b.z - a.z) * t - Math.sin(heading) * side, heading };
  };

  const locate = (x: number, z: number): Located => {
    let best = { gap: Infinity, s: 0, side: 0 };
    line.forEach((a, i) => {
      const b = next(i);
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const [px, pz] = [x - a.x - dx * t, z - a.z - dz * t];
      const gap = Math.hypot(px, pz);
      if (gap < best.gap) best = { gap, s: along[i] + (along[i + 1] - along[i]) * t, side: px * dz - pz * dx >= 0 ? gap : -gap };
    });
    return { s: wrap(best.s, length), side: best.side };
  };

  return { ...def, length, at, locate };
}

export const COURSES: CourseDef[] = [
  {
    id: "meadow", name: "くさはら", half: 5.5, start: 70,
    points: [[0, -60], [0, 0], [0, 45], [18, 72], [50, 68], [62, 40], [44, 16], [56, -14], [74, -46], [52, -82], [16, -86]],
  },
  {
    id: "beach", name: "はまべ", half: 6, start: 40,
    points: [[0, -70], [0, -10], [-10, 30], [4, 72], [40, 94], [76, 72], [62, 36], [82, 0], [70, -46], [80, -86], [44, -106], [10, -100]],
  },
  {
    id: "forest", name: "もりのみち", half: 5, start: 30,
    points: [[0, -50], [0, 0], [-14, 34], [-46, 42], [-54, 74], [-24, 94], [10, 74], [42, 90], [68, 64], [44, 36], [64, 6], [46, -28], [68, -62], [38, -84], [8, -78]],
  },
  {
    id: "snow", name: "ゆきやま", half: 5.5, start: 30, jumps: [78],
    points: [[0, -60], [0, -5], [0, 45], [16, 80], [52, 86], [74, 58], [52, 34], [32, 8], [52, -18], [90, -18], [108, -50], [88, -82], [46, -70], [20, -90]],
  },
];
