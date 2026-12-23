// 渡し船の通り道と、止まる所。進み方はバス（bus.ts）と同じ計算を使う。描画に依存しない。
import type { Line, Stop } from "./bus.ts";
import { polyline } from "./layout.js";
import type { Circle, Point } from "./movement.ts";
import { BRIDGE_PILLARS, type Landing, nearestOnRiver, onRiver, RIVER } from "./river.ts";

/** 行きと帰りの線の、川の真ん中からのずれ。 */
const LANE = 0.5;
/** 船着き場の前では、つないだ舟に触れないよう、向こう岸へ寄って止まる。 */
const KEEP_OFF = 1.1;
const KEEP_OFF_WITHIN = 12;
/** 両端で向きを変える所の、半円の半径と、広げ始める長さ。 */
const TURN = 1.7;
const EASE = 9;
/** いちばん端の船着き場を過ぎてから、向きを変える。 */
const BEYOND = 9;
const STEP = 1.5;
const STAND_INLAND = 4.6;

const beside = (along: number, off: number): Point => {
  const { x, z, heading } = onRiver(along);
  return { x: x + Math.cos(heading) * off, z: z - Math.sin(heading) * off };
};

const ease = (t: number) => t * t * (3 - 2 * t);
const docks = (landings: Landing[]) => landings.map(({ to }) => nearestOnRiver(to));

/** 船着き場の前で、岸から離れる分のずれ。 */
const keepOff = (landings: Landing[], along: number) => docks(landings).reduce((sum, dock) =>
  sum - dock.side * KEEP_OFF * ease(Math.max(0, 1 - Math.abs(along - dock.along) / KEEP_OFF_WITHIN)), 0);

/** 川を下って上る、閉じた線。 */
function course(landings: Landing[]): Line {
  const marks = docks(landings).map(({ along }) => along);
  const [top, bottom] = [Math.max(4, marks[0] - BEYOND), Math.min(RIVER.length - 4, marks.at(-1) + BEYOND)];
  const count = Math.ceil((bottom - top) / STEP);
  const off = (along: number) => {
    const t = Math.max(0, 1 - Math.min(along - top, bottom - along) / EASE);
    return LANE + (TURN - LANE) * ease(t);
  };
  const lane = Array.from({ length: count + 1 }, (_, i) => top + ((bottom - top) * i) / count);
  const bend = (along: number, way: 1 | -1) => {
    const { x, z, heading } = onRiver(along);
    return Array.from({ length: 7 }, (_, i) => {
      const a = ((i + 1) / 8) * Math.PI;
      const [side, ahead] = [Math.cos(a) * TURN * way, Math.sin(a) * TURN * way];
      return { x: x + Math.cos(heading) * side + Math.sin(heading) * ahead, z: z - Math.sin(heading) * side + Math.cos(heading) * ahead };
    });
  };
  const points = [
    ...lane.map((along) => beside(along, keepOff(landings, along) + off(along))), ...bend(bottom, 1),
    ...[...lane].reverse().map((along) => beside(along, keepOff(landings, along) - off(along))), ...bend(top, -1),
  ];
  return polyline([...points, points[0]], {});
}

/**
 * 止まる順。上流から海まで下り、両端のほかは帰りにも止まる。
 * stops は船の止まる線の上の点、landingOf は船着き場の番号。
 */
export function ferryRoute(landings: Landing[]) {
  const down = landings.map((_, i) => i);
  const landingOf = [...down, ...down.slice(1, -1).reverse()];
  const stops: Stop[] = landingOf.map((i, k) => {
    const { id, name, to } = landings[i];
    const { along } = nearestOnRiver(to);
    return { id: `${id}:${k < landings.length ? "down" : "up"}`, name, ...beside(along, keepOff(landings, along) + (k < landings.length ? LANE : -LANE)) };
  });
  return { line: course(landings), stops, landingOf };
}

/** 渡し船を待つ所。舟を借りる桟橋と分け、どちらに乗るかを立つ場所で選べるようにする。 */
export function standOf({ from, to }: Landing) {
  const inland = Math.sign(from.x - to.x);
  return { x: from.x + inland * STAND_INLAND, z: from.z, inland, sign: { x: from.x + inland * STAND_INLAND, z: from.z + 1.5 } };
}

/** p のそばの岸と橋の柱。よけて進むときに、岸へ乗り上げない。 */
export function banksNear(p: Point, within = 50): Circle[] {
  const { along } = nearestOnRiver(p);
  const circles: Circle[] = [...BRIDGE_PILLARS];
  for (let a = Math.max(0, along - within); a <= Math.min(RIVER.length, along + within); a += 1.5) {
    const { half } = nearestOnRiver(onRiver(a));
    for (const side of [1, -1]) circles.push({ ...beside(a, side * (half + 1)), r: 1 });
  }
  return circles;
}
