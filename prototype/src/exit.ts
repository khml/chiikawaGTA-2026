// 車から降りる場所の選び方。壁際や桟橋の上でも、全員が物に埋まらず、壁の向こうへも出ないようにする。
import type { Bounds, Circle, Obstacle, Point } from "./movement.ts";
import { BODY_RADIUS, resolvePosition } from "./movement.ts";
import type { Pose } from "./vehicle.ts";
import { carCircles } from "./vehicle.ts";

/** 降りる車。exits は、最初に試す場所。 */
interface Boarded { state: Pose; exits(): Point[] }
interface Surroundings { walls: Obstacle[]; others: Circle[]; bounds: Bounds; space: number }

// 車のすぐ脇がふさがっているときに、順に広げて探す
const RINGS = [1.5, 1.8, 2.1, 2.4, 2.7, 3, 3.3, 3.6, 4, 4.5, 5, 5.5, 6];
const DIRECTIONS = 32;
const SAMPLE = 0.15;
const CELL = 0.3;
// 車からここまで離れられれば、開けた所に出たとみなす
const OPEN_AT = RINGS.at(-1) + 1;
// 降りる人が届かない遠くの物は調べない
const NEARBY = RINGS.at(-1) + 3;

const distanceTo = (o: Obstacle, { x, z }: Point) => "r" in o
  ? Math.hypot(o.x - x, o.z - z) - o.r
  : Math.hypot(Math.max(o.minX - x, 0, x - o.maxX), Math.max(o.minZ - z, 0, z - o.maxZ));

const unmoved = (spot: Point, obstacles: Obstacle[], bounds: Bounds, radius?: number) => {
  const p = resolvePosition(spot, obstacles, bounds, radius);
  return Math.hypot(p.x - spot.x, p.z - spot.z) < 0.01;
};

/**
 * 車から spot まで、壁を越えずに行けるか。越えると海の中や家の裏に降りる。
 * 体より狭い隙間を抜けないように、体の半径で調べる。
 */
function reachable(from: Point, spot: Point, walls: Obstacle[], bounds: Bounds) {
  const steps = Math.ceil(Math.hypot(spot.x - from.x, spot.z - from.z) / SAMPLE);
  return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) =>
    unmoved({ x: from.x + (spot.x - from.x) * t, z: from.z + (spot.z - from.z) * t }, walls, bounds, BODY_RADIUS));
}

/**
 * 周りの開けた所から、歩いて入れる場所のます目を求め、spot がそこにつながるかを返す関数。
 * 停まっている車と壁で閉じた所に降りると、出られなくなる。
 */
function openness({ x, z }: Point, obstacles: Obstacle[], bounds: Bounds) {
  const cells = Math.round(OPEN_AT / CELL);
  const key = (i: number, k: number) => `${i},${k}`;
  const free = (i: number, k: number) => unmoved({ x: x + i * CELL, z: z + k * CELL }, obstacles, bounds, BODY_RADIUS);
  const open = new Set<string>();
  const queue: [number, number][] = [];
  const visit = (i: number, k: number) => {
    if (Math.max(Math.abs(i), Math.abs(k)) > cells || open.has(key(i, k)) || !free(i, k)) return;
    open.add(key(i, k));
    queue.push([i, k]);
  };
  for (let n = -cells; n <= cells; n++) {
    for (const edge of [-cells, cells]) {
      visit(n, edge);
      visit(edge, n);
    }
  }
  while (queue.length) {
    const [i, k] = queue.pop();
    visit(i + 1, k);
    visit(i - 1, k);
    visit(i, k + 1);
    visit(i, k - 1);
  }
  return (spot: Point) => {
    const i = Math.floor((spot.x - x) / CELL);
    const k = Math.floor((spot.z - z) / CELL);
    return [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]].some(([a, b]) =>
      open.has(key(a, b)) && reachable(spot, { x: x + a * CELL, z: z + b * CELL }, obstacles, bounds));
  };
}

function* candidates(car: Boarded): Generator<Point> {
  yield* car.exits();
  const { x, z, heading } = car.state;
  for (const distance of RINGS) {
    for (let k = 0; k < DIRECTIONS; k++) {
      // 横を先に試し、前後へ回る
      const angle = heading + Math.PI / 2 + (k * Math.PI * 2) / DIRECTIONS;
      yield { x: x + Math.sin(angle) * distance, z: z + Math.cos(angle) * distance };
    }
  }
}

/**
 * count 人の降りる場所。walls は動かない物、others は車や人の円、space は1人が占める半径。
 */
export function exitSpots(car: Boarded, count: number, { walls, others, bounds, space }: Surroundings) {
  const near = walls.filter((o) => distanceTo(o, car.state) < NEARBY);
  const body = carCircles(car.state);
  const leadsOut = openness(car.state, [...near, ...others, ...body], bounds);
  const spots = [...candidates(car)];
  const known = new Map<Point, boolean>();
  // 経路を調べるのは重いので、空いている候補にだけ、1回ずつ行う
  const inside = (spot: Point) => known.get(spot) ?? known.set(spot, reachable(car.state, spot, near, bounds)).get(spot);
  const taken: Circle[] = [];
  return Array.from({ length: count }, () => {
    const around = [...near, ...others, ...body, ...taken];
    const found = spots.find((s) => unmoved(s, around, bounds) && leadsOut(s) && inside(s));
    // 条件を満たす所がないときも、壁の向こうではない候補から選ぶ
    const spot = found ?? resolvePosition(spots.find(inside) ?? car.exits()[0], around, bounds);
    taken.push({ x: spot.x, z: spot.z, r: space });
    return spot;
  });
}
