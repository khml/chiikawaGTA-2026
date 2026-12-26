// 川の舟の進み方、岸や橋の柱への当たり方、降りる場所の決まり。描画に依存しない。
import { type Bounds, type Circle, type Obstacle, type Point, resolvePosition } from "./movement.ts";
import { BRIDGE_PILLARS, gapToRiver, keepAfloat, type Landing, nearestOnRiver, onRiver, RIVER } from "./river.ts";

export const ROW_SPEED = 4.4;
const BACK_SPEED = 1.8;
const PUSH = 3.2;
const DRAG = 0.55;
const BRAKE = 3;
/** 横へ滑る勢いは早く消す。残すと、曲がった先の岸へ流される。 */
const SIDE_DRAG = 3;
const TURN = 1.25;
/** 真ん中の流れの速さ。こぐ速さより十分遅くし、上りでも戻されない。 */
export const FLOW = 0.7;
/** 海へ出たら流れを消す。止めた舟が沖の端に押しつけられない。 */
const CALM_BEFORE_END = 45;
const BOUNCE = 0.35;
/** 舟の前と後ろを、1つずつの円で見る。 */
const HULL = [0.95, -0.95];
export const HULL_RADIUS = 0.72;
export const DOCK_REACH = 3;

export interface Boat extends Point { heading: number; vx: number; vz: number }
export interface Oars { push: number; steer: number; brake?: boolean }

export const createBoat = ({ x, z }: Point, heading: number): Boat => ({ x, z, heading, vx: 0, vz: 0 });

export const boatCircles = ({ x, z, heading }: { x: number; z: number; heading: number }): Circle[] =>
  HULL.map((along) => ({ x: x + Math.sin(heading) * along, z: z + Math.cos(heading) * along, r: HULL_RADIUS }));

/** その場の流れ。岸へ近いほど弱く、岸のそばでは止めておける。 */
export function flowAt(p: Point): Point {
  const near = nearestOnRiver(p);
  const across = Math.min(1, (near.gap + near.half) / near.half);
  const strength = FLOW * (1 - across ** 2) * Math.min(1, (RIVER.length - near.along) / CALM_BEFORE_END);
  const { heading } = onRiver(near.along);
  return { x: Math.sin(heading) * strength, z: Math.cos(heading) * strength };
}

/** 1刻み進める。boat を書き換え、強く当たったときだけ、その速さを返す。others は、ほかの舟など。 */
export function stepBoat(boat: Boat, { push, steer, brake = false }: Oars, dt: number, others: Circle[] = []): number {
  boat.heading += steer * TURN * dt;
  const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
  let along = boat.vx * sin + boat.vz * cos;
  const side = (boat.vx * cos - boat.vz * sin) * Math.exp(-SIDE_DRAG * dt);
  const limit = push > 0 ? ROW_SPEED * push : BACK_SPEED * push;
  along = push && Math.abs(limit - along) > 0.01
    ? along + Math.sign(limit - along) * Math.min(Math.abs(limit - along), PUSH * dt)
    : along * Math.exp(-(brake ? BRAKE : DRAG) * dt);
  boat.vx = sin * along + cos * side;
  boat.vz = cos * along - sin * side;

  const flow = flowAt(boat);
  boat.x += (boat.vx + flow.x) * dt;
  boat.z += (boat.vz + flow.z) * dt;

  let hit = 0;
  const shove = (from: Point, to: Point) => {
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const depth = Math.hypot(dx, dz);
    if (depth < 1e-6) return;
    const [nx, nz] = [dx / depth, dz / depth];
    // 押された端が岸から離れる向きへ、舳先も回す。向きが残ると、岸へこぎ続けて動けなくなる
    boat.heading += ((from.z - boat.z) * dx - (from.x - boat.x) * dz) * 0.35;
    boat.x += dx;
    boat.z += dz;
    const into = boat.vx * nx + boat.vz * nz;
    if (into >= 0) return;
    hit = Math.max(hit, -into);
    boat.vx -= nx * into * (1 + BOUNCE);
    boat.vz -= nz * into * (1 + BOUNCE);
  };
  for (const end of [0, 1]) {
    for (const o of [...BRIDGE_PILLARS, ...others]) {
      const c = boatCircles(boat)[end];
      const gap = Math.hypot(c.x - o.x, c.z - o.z);
      const over = c.r + o.r - gap;
      if (over > 0) shove(c, { x: c.x + ((c.x - o.x) / (gap || 1)) * over, z: c.z + ((c.z - o.z) / (gap || 1)) * over });
    }
    const c = boatCircles(boat)[end];
    shove(c, keepAfloat(c, HULL_RADIUS));
  }
  return hit > 1.2 ? hit : 0;
}

const gapTo = (p: Point, { to }: Landing) => Math.hypot(p.x - to.x, p.z - to.z);
export const nearestLanding = (p: Point, landings: Landing[]) => landings.reduce((a, b) => (gapTo(p, a) <= gapTo(p, b) ? a : b));
/** 舟を返せる船着き場。離れていれば null。 */
export function dockAt(p: Point, landings: Landing[]) {
  const landing = nearestLanding(p, landings);
  return gapTo(p, landing) < DOCK_REACH ? landing : null;
}

/** つないだ舟の場所。桟橋の先に、川の流れに沿って横付けする。 */
export function mooring({ from, to }: Landing) {
  const { heading } = onRiver(nearestOnRiver(to).along);
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const out = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
  const p = { x: to.x + out.x * 0.9, z: to.z + out.z * 0.9 };
  return { ...(gapToRiver(p) < -HULL_RADIUS ? p : to), heading };
}

/** 桟橋から上がった所の、count 人が立てる場所。物の中と、エリアの外は選ばない。 */
export function ashore({ from, to }: Landing, count: number, obstacles: Obstacle[], bounds: Bounds): Point[] {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const inland = { x: (from.x - to.x) / length, z: (from.z - to.z) / length };
  const spots: Point[] = [];
  for (let deep = 0.6; deep < 7 && spots.length < count; deep += 0.4) {
    for (const across of [0, 0.9, -0.9, 1.8, -1.8]) {
      const p = { x: from.x + inland.x * deep + inland.z * across, z: from.z + inland.z * deep - inland.x * across };
      const q = resolvePosition(p, obstacles, bounds);
      if (Math.hypot(p.x - q.x, p.z - q.z) > 0.01 || spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 0.8)) continue;
      spots.push(p);
      if (spots.length === count) break;
    }
  }
  while (spots.length < count) spots.push(resolvePosition(from, obstacles, bounds));
  return spots;
}
