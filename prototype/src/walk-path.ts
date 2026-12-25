// 住人が持ち場の間を歩く道すじ。道の脇を通り、物をよけ、車道は渡るだけにする。描画には依存しない。
// route.ts の道案内は道の中心を通るので、そのまま住人に使うと町の車を止めてしまう。
import { roadHalfOf } from "./layout.ts";
import type { Obstacle, Point } from "./movement.ts";

export interface WalkArea {
  center: Point; half: number; obstacles: Obstacle[];
  roads: { points: Point[]; half?: number }[]; parking?: Point[];
}
export type WalkGrid = ReturnType<typeof createWalkGrid>;

const CELL = 0.5;
/** 住人の体の半径に、少しの余りを足した分。 */
const CLEAR = 0.45;
// 道の端から外の、路肩として歩く幅
const SHOULDER = 1.6;
const ROAD_COST = 6;
const SHOULDER_COST = 1;
const OPEN_COST = 1.4;
// 停まっている車の上は跳び越えることになるので、なるべく回る
const PARKED_COST = 8;
const PARKED_REACH = 1.8;

export function createWalkGrid({ center, half, obstacles, roads, parking = [] }: WalkArea) {
  const size = Math.round((half * 2) / CELL) + 1;
  const cost = new Float32Array(size * size).fill(OPEN_COST);
  const at = (i: number) => ({ x: center.x - half + (i % size) * CELL, z: center.z - half + Math.floor(i / size) * CELL });
  const column = (x: number) => Math.max(0, Math.min(size - 1, Math.round((x - center.x + half) / CELL)));
  const row = (z: number) => Math.max(0, Math.min(size - 1, Math.round((z - center.z + half) / CELL)));
  const cellOf = (p: Point) => row(p.z) * size + column(p.x);
  // 起動のたびに何十万升も塗るので、升ごとに点を作らず、座標のまま渡す
  const paint = (minX: number, maxX: number, minZ: number, maxZ: number, visit: (i: number, x: number, z: number) => void) => {
    const [left, right, last] = [column(minX), column(maxX), row(maxZ)];
    for (let r = row(minZ); r <= last; r++) {
      const z = center.z - half + r * CELL;
      for (let c = left; c <= right; c++) visit(r * size + c, center.x - half + c * CELL, z);
    }
  };

  // いちばん近い道の端までの距離。道の上は負
  const edge = new Float32Array(size * size).fill(Infinity);
  for (const road of roads) {
    const { points } = road;
    const half = roadHalfOf(road);
    const reach = half + SHOULDER;
    for (let k = 1; k < points.length; k++) {
      const [a, b] = [points[k - 1], points[k]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const square = dx * dx + dz * dz || 1;
      paint(Math.min(a.x, b.x) - reach, Math.max(a.x, b.x) + reach, Math.min(a.z, b.z) - reach, Math.max(a.z, b.z) + reach, (i, x, z) => {
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / square));
        const gapX = x - a.x - dx * t;
        const gapZ = z - a.z - dz * t;
        edge[i] = Math.min(edge[i], Math.sqrt(gapX * gapX + gapZ * gapZ) - half);
      });
    }
  }
  edge.forEach((gap, i) => {
    if (gap < SHOULDER) cost[i] = gap < 0 ? ROAD_COST : SHOULDER_COST;
  });
  for (const spot of parking) {
    paint(spot.x - PARKED_REACH, spot.x + PARKED_REACH, spot.z - PARKED_REACH, spot.z + PARKED_REACH, (i, x, z) => {
      if (Math.hypot(x - spot.x, z - spot.z) < PARKED_REACH) cost[i] = PARKED_COST;
    });
  }
  // 0 は通れない升
  for (const o of obstacles) {
    const [minX, maxX, minZ, maxZ] = "r" in o ? [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r] : [o.minX, o.maxX, o.minZ, o.maxZ];
    paint(minX - CLEAR, maxX + CLEAR, minZ - CLEAR, maxZ + CLEAR, (i, x, z) => {
      const gap = "r" in o ? Math.hypot(x - o.x, z - o.z) - o.r
        : Math.hypot(x - Math.max(o.minX, Math.min(x, o.maxX)), z - Math.max(o.minZ, Math.min(z, o.maxZ)));
      if (gap < CLEAR) cost[i] = 0;
    });
  }

  const free = (p: Point) => cost[cellOf(p)] > 0;

  function nearestFree(p: Point) {
    const start = cellOf(p);
    if (cost[start]) return start;
    for (let ring = 1; ring < size; ring++) {
      let best = -1;
      let gap = Infinity;
      paint(p.x - ring * CELL, p.x + ring * CELL, p.z - ring * CELL, p.z + ring * CELL, (i, x, z) => {
        const d = Math.hypot(x - p.x, z - p.z);
        if (cost[i] && d < gap) [best, gap] = [i, d];
      });
      if (best >= 0) return best;
    }
    return start;
  }

  function search(start: number, goal: number): number[] | null {
    // Float32 だと丸めで同じ升が何度も「近くなった」ことになり、探索が終わらない
    const total = new Float64Array(size * size).fill(Infinity);
    const from = new Int32Array(size * size).fill(-1);
    const heap: [number, number][] = [];
    const push = (key: number, value: number) => {
      let i = heap.push([key, value]) - 1;
      for (let up = (i - 1) >> 1; i && heap[up][0] > heap[i][0]; i = up, up = (i - 1) >> 1) [heap[up], heap[i]] = [heap[i], heap[up]];
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let least = i;
          for (const child of [i * 2 + 1, i * 2 + 2]) if (heap[child]?.[0] < heap[least][0]) least = child;
          if (least === i) break;
          [heap[least], heap[i]] = [heap[i], heap[least]];
          i = least;
        }
      }
      return top;
    };
    const left = (i: number) => Math.hypot((i % size) - (goal % size), Math.floor(i / size) - Math.floor(goal / size)) * CELL;
    total[start] = 0;
    push(left(start), start);
    while (heap.length) {
      const [key, i] = pop();
      if (i === goal) break;
      if (key > total[i] + left(i) + 0.001) continue;
      const [c, r] = [i % size, Math.floor(i / size)];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if ((!dr && !dc) || c + dc < 0 || c + dc >= size || r + dr < 0 || r + dr >= size) continue;
          const next = i + dr * size + dc;
          // 斜めに角をかすめると、体が物にめり込む
          if (!cost[next] || (dr && dc && (!cost[i + dc] || !cost[i + dr * size]))) continue;
          const value = total[i] + CELL * (dr && dc ? Math.SQRT2 : 1) * cost[next];
          if (value >= total[next]) continue;
          total[next] = value;
          from[next] = i;
          push(value + left(next), next);
        }
      }
    }
    if (start !== goal && from[goal] < 0) return null;
    const cells = [goal];
    while (cells[0] !== start) cells.unshift(from[cells[0]]);
    return cells;
  }

  /** a から b へまっすぐ行く歩きにくさ。物にぶつかるなら Infinity。 */
  function straight(a: Point, b: Point) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(length / (CELL / 2)) || 1;
    let total = 0;
    for (let k = 0; k <= steps; k++) {
      const value = cost[cellOf({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps })];
      if (!value) return Infinity;
      total += value;
    }
    return (total / (steps + 1)) * length;
  }

  /** from から to までの点の列。升目の角をならす。道がつながっていなければ null。 */
  function find(from: Point, to: Point): Point[] | null {
    const cells = search(nearestFree(from), nearestFree(to));
    if (!cells) return null;
    const points = cells.map(at);
    const walked = [0];
    for (let i = 1; i < cells.length; i++) {
      walked.push(walked[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z) * cost[cells[i]]);
    }
    const out = [points[0]];
    for (let i = 0; i < cells.length - 1;) {
      let next = i + 1;
      // ならした線が車道に長く乗らないよう、升目をたどるより歩きにくくなる近道はしない
      for (let j = i + 2; j < cells.length; j++) {
        if (straight(points[i], points[j]) <= (walked[j] - walked[i]) * 1.02 + CELL) next = j;
        else if (j - next > 12) break;
      }
      out.push(points[next]);
      i = next;
    }
    // 端は升の中心ではなく、言われた場所そのものにする
    const ends = [{ x: from.x, z: from.z }, ...out.slice(1, -1), { x: to.x, z: to.z }];
    return ends.filter((p, i) => !i || Math.hypot(p.x - ends[i - 1].x, p.z - ends[i - 1].z) > 0.001);
  }

  return { find, free };
}
