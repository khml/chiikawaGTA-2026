// 町に建つ家の、描画に依存しない寸法と当たり判定。家の正面は、向きをかける前の +Z。

import type { Circle, Point } from "./movement.ts";

type Home = Point & { face?: number };

export const CAVE_WALL_RADIUS = 2.9;
/** 入口として開ける、正面からの角度。 */
export const CAVE_OPENING = (55 * Math.PI) / 180;

/** 壁の岩の中心。当たり判定が隣と重なる間隔にして、すき間から抜けられないようにする。 */
export const CAVE_ROCKS: Circle[] = Array.from({ length: 12 }, (_, i) => {
  const a = CAVE_OPENING + (i / 11) * (Math.PI * 2 - CAVE_OPENING * 2);
  return { x: Math.sin(a) * CAVE_WALL_RADIUS, z: Math.cos(a) * CAVE_WALL_RADIUS, r: 0.7 };
});

export const CAVE_FURNITURE = [
  { kind: "bed", x: -1.1, z: -1.1, r: 0.65 },
  { kind: "table", x: 0.95, z: -1.05, r: 0.45 },
  { kind: "shelf", x: 1.75, z: 0.35, r: 0.35 },
];

/** 家の中の位置を、エリアの座標にする。 */
export const fromHome = ({ x, z, face = 0 }: Home, localX: number, localZ: number): Point => ({
  x: x + localX * Math.cos(face) + localZ * Math.sin(face),
  z: z - localX * Math.sin(face) + localZ * Math.cos(face),
});

export const caveSolids = (mark: Home): Circle[] => [...CAVE_ROCKS, ...CAVE_FURNITURE]
  .map((o) => ({ ...fromHome(mark, o.x, o.z), r: o.r }));
