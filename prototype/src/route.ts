// 町の中の道のりを求める。描画には依存しない。道案内のほか、住人の行き来や依頼の行き先でも使えるようにする。
import { ROAD_WIDTH } from "./layout.js";
import type { Obstacle, Point } from "./movement.ts";

interface Node extends Point { next: { to: number; length: number }[] }
/** 道の1区間。a と b は点の番号、line は何本目の道か。 */
interface Edge { a: number; b: number; line: number }
/** 道へ乗り降りする所。gap は、そこまでの道の外の長さ。 */
interface Access { edge: Edge; at: Point; gap: number }
type Leg = (access: Access) => number;
type Origin = { start: Access; id?: undefined } | { id: number; start?: undefined };
export interface RoutedArea { roads: { points: Point[] }[]; passages: Point[][]; obstacles: Obstacle[] }
export interface Route { points: Point[]; length: number; gap: number }
export type Router = ReturnType<typeof createRouter>;

/** 近いとみなす距離。これより近く、まっすぐ行ける所へは、道へ回らせない。 */
export const NEAR = ROAD_WIDTH * 3;
// いちばん近い道より少し遠い道からも乗り降りできるようにする。いちばん近い1点だけだと、行き先と反対へ戻る案内が出る
const SLACK = ROAD_WIDTH * 2;
// これより小さい円（木、切り株、家具）は歩いてよけられるので、道までのつなぎをさえぎらない
const BIG = 1.4;

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const lengthOf = (points: Point[]) => points.reduce((sum, p, i) => (i ? sum + between(points[i - 1], p) : 0), 0);

/** 線分 a-b 上で p にいちばん近い点。 */
export function closestOn(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const square = dx * dx + dz * dz;
  const t = square ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / square)) : 0;
  return { x: a.x + dx * t, z: a.z + dz * t };
}

const contains = (o: Obstacle, p: Point) => ("r" in o ? between(o, p) < o.r : p.x > o.minX && p.x < o.maxX && p.z > o.minZ && p.z < o.maxZ);

function crosses(o: Obstacle, a: Point, b: Point) {
  // 道までのつなぎを何百本も調べるので、離れた物は先に外し、配列を作らずに測る
  const [minX, maxX, minZ, maxZ] = "r" in o ? [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r] : [o.minX, o.maxX, o.minZ, o.maxZ];
  if (Math.max(a.x, b.x) < minX || Math.min(a.x, b.x) > maxX || Math.max(a.z, b.z) < minZ || Math.min(a.z, b.z) > maxZ) return false;
  if ("r" in o) return between(o, closestOn(o, a, b)) < o.r;
  const steps = Math.ceil(between(a, b) * 2) || 1;
  return Array.from({ length: steps + 1 }, (_, i) => i / steps)
    .some((t) => contains(o, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }));
}

/** 道と通路の点を、同じ場所なら1つにまとめてつないだもの。 */
function graphOf(areas: RoutedArea[]) {
  const nodes: Node[] = [];
  const ids = new Map<string, number>();
  const edges = new Map<string, Edge>();
  const idOf = (p: Point) => {
    const key = `${Math.round(p.x * 100)},${Math.round(p.z * 100)}`;
    if (!ids.has(key)) {
      ids.set(key, nodes.length);
      nodes.push({ x: p.x, z: p.z, next: [] });
    }
    return ids.get(key);
  };
  areas.flatMap((area) => [...area.roads.map((road) => road.points), ...area.passages]).forEach((points, line) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [idOf(points[i - 1]), idOf(points[i])];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      // 通路は両端のエリアが同じ線を持つ
      if (a === b || edges.has(key)) continue;
      const length = between(nodes[a], nodes[b]);
      edges.set(key, { a, b, line });
      nodes[a].next.push({ to: b, length });
      nodes[b].next.push({ to: a, length });
    }
  });
  return { nodes, edges: [...edges.values()] };
}

/** いちばん小さい値から取り出す入れ物。 */
function queue() {
  const heap: [key: number, value: number][] = [];
  return {
    get size() { return heap.length; },
    push(key: number, value: number) {
      let i = heap.push([key, value]) - 1;
      for (let up = (i - 1) >> 1; i && heap[up][0] > heap[i][0]; i = up, up = (i - 1) >> 1) [heap[up], heap[i]] = [heap[i], heap[up]];
    },
    pop() {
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
    },
  };
}

/** areas は world.js のエリア。道が変わったら作り直す。 */
export function createRouter(areas: RoutedArea[]) {
  const { nodes, edges } = graphOf(areas);
  const blocking = areas.flatMap((area) => area.obstacles)
    .filter((o) => o.water || o.kind === "hedge" || !("r" in o) || o.r >= BIG);

  /** a から b へ、家、池、囲いにさえぎられずにまっすぐ歩けるか。端がめり込んでいる物は数えない。 */
  const clear = (a: Point, b: Point) => !blocking.some((o) => crosses(o, a, b) && !contains(o, a) && !contains(o, b));

  const byGap = (p: Point): Access[] => edges.map((edge) => {
    const at = closestOn(p, nodes[edge.a], nodes[edge.b]);
    return { edge, at, gap: between(p, at) };
  }).sort((m, n) => m.gap - n.gap);

  /** p から道へ乗り降りできる所。歩きは近くの道ごとに1か所、車はいちばん近い所だけ。 */
  function accesses(p: Point, road: boolean) {
    const sorted = byGap(p);
    const nearest = sorted.filter(({ gap }) => gap <= sorted[0].gap + 0.01);
    if (road) return nearest;
    const found = new Map<number, Access>();
    let limit = Infinity;
    for (const access of sorted) {
      if (access.gap > limit) break;
      if (found.has(access.edge.line) || !clear(p, access.at)) continue;
      if (!found.size) limit = access.gap + SLACK;
      found.set(access.edge.line, access);
    }
    // 海の中や小島は、さえぎられていても、いちばん近い道から向かう
    return found.size ? [...found.values()] : nearest;
  }

  /** 道に乗る所 starts から、降りる所 goals までのいちばん短い点の列。つながっていなければ null。 */
  function along(starts: Access[], goals: Access[], legs: { in: Leg; out: Leg }): Point[] | null {
    const cost: number[] = new Array(nodes.length).fill(Infinity);
    const from: Origin[] = new Array(nodes.length);
    const open = queue();
    const offer = (id: number, value: number, origin: Origin) => {
      if (value >= cost[id]) return;
      cost[id] = value;
      from[id] = origin;
      open.push(value, id);
    };
    for (const start of starts) {
      for (const id of [start.edge.a, start.edge.b]) offer(id, legs.in(start) + between(start.at, nodes[id]), { start });
    }
    while (open.size) {
      const [value, id] = open.pop();
      if (value > cost[id]) continue;
      for (const { to, length } of nodes[id].next) offer(to, value + length, { id });
    }
    let best: { total: number; goal: Access } & Origin | null = null;
    for (const goal of goals) {
      for (const id of [goal.edge.a, goal.edge.b]) {
        const total = cost[id] + between(nodes[id], goal.at) + legs.out(goal);
        if (total < (best?.total ?? Infinity)) best = { total, goal, id };
      }
      // 同じ区間の中なら、分かれ目まで行かずに向かう
      for (const start of starts.filter(({ edge }) => edge === goal.edge)) {
        const total = legs.in(start) + between(start.at, goal.at) + legs.out(goal);
        if (total < (best?.total ?? Infinity)) best = { total, goal, start };
      }
    }
    if (!best) return null;
    const points: Point[] = [];
    let { start, id }: Origin = best;
    while (!start) {
      points.unshift(nodes[id]);
      ({ start, id } = from[id]);
    }
    return [start.at, ...points, best.goal.at].map(({ x, z }) => ({ x, z }));
  }

  /**
   * from から to までの { points, length, gap }。道がつながっていなければ null。
   * road: true は車や道を歩く住人向けで、points は道の上だけを通り、gap は道の終わりから to までの残り。
   * 省くと歩き向けで、points は from から to までで、gap は 0。
   */
  function route(from: Point, to: Point, { road = false } = {}): Route | null {
    const starts = accesses(from, road);
    const goals = accesses(to, road);
    if (road) {
      const points = along(starts, goals, { in: () => 0, out: () => 0 });
      return points && { points: trim(points), length: lengthOf(points), gap: between(points.at(-1), to) };
    }
    const direct = between(from, to);
    // 道を通る方が長くなるのは避けられないので、近ければまっすぐ向かう
    if (direct <= Math.max(NEAR, starts[0].gap + goals[0].gap) && clear(from, to)) {
      return { points: [{ x: from.x, z: from.z }, { x: to.x, z: to.z }], length: direct, gap: 0 };
    }
    const middle = along(starts, goals, { in: ({ gap }) => gap, out: ({ gap }) => gap });
    if (!middle) return null;
    const points = trim([{ x: from.x, z: from.z }, ...middle, { x: to.x, z: to.z }]);
    return { points, length: lengthOf(points), gap: 0 };
  }

  return { route, clear };
}

/** 重なった点を除く。向きを測れない区間を残さない。 */
const trim = (points: Point[]) => points.filter((p, i) => !i || between(p, points[i - 1]) > 0.001);
