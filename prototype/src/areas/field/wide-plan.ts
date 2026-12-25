// 90m四方に広げた野原の配置。座標はエリアの中心が原点で、-z が北。いまの60m四方の中の物は動かさない。
import { SIZES } from "../../area-sizes.ts";
import type { Box, Circle, Point, Rect } from "../../movement.ts";
import { mazeAt } from "./maze.ts";

export const WIDE_HALF = SIZES.field;

/** 牧場の柵の内側。道のない東の端に置く。 */
export const PEN: Rect = { minX: 28, maxX: 39, minZ: -11, maxZ: 11 };
/** 西側の出入り口の幅。車（幅1.7m）が入れず、子は通れる。 */
export const PEN_GATE = 1.6;
export const TROUGH = { x: 37.6, z: -6, halfX: 0.45, halfZ: 1.1 };
export const HAY_PILE = { x: 36.8, z: 7.5, r: 0.9 };
const RAIL = 0.15;

export const penSolids = (): (Box | Circle)[] => {
  const { minX, maxX, minZ, maxZ } = PEN;
  const middle = (minZ + maxZ) / 2;
  return [
    { minX: minX - RAIL, maxX: maxX + RAIL, minZ: minZ - RAIL, maxZ: minZ },
    { minX: minX - RAIL, maxX: maxX + RAIL, minZ: maxZ, maxZ: maxZ + RAIL },
    { minX: maxX, maxX: maxX + RAIL, minZ, maxZ },
    { minX: minX - RAIL, maxX: minX, minZ, maxZ: middle - PEN_GATE / 2 },
    { minX: minX - RAIL, maxX: minX, minZ: middle + PEN_GATE / 2, maxZ },
  ];
};
/** 柵の中の、動物が避ける物。 */
export const penThings = (): (Box | Circle)[] => [
  { minX: TROUGH.x - TROUGH.halfX, maxX: TROUGH.x + TROUGH.halfX, minZ: TROUGH.z - TROUGH.halfZ, maxZ: TROUGH.z + TROUGH.halfZ },
  { ...HAY_PILE },
];

export const MAZE_ORIGIN: Point = { x: 11, z: 25.5 };
export const MAZE = mazeAt(MAZE_ORIGIN);

/** 歩く小道。地面の色だけで、道の計算（車と町の車）には入れない。 */
export const TRAILS: Point[][] = [
  [{ x: 23, z: 4 }, { x: 25.5, z: 0.5 }, { x: 28, z: 0 }],
  [{ x: 6, z: 20 }, { x: 8, z: 24.5 }, { x: MAZE.entrance.outside.x, z: MAZE.entrance.outside.z }],
];

/** 牧場と迷路の間の駐車場所。 */
export const WIDE_PARKING = [{ x: 27, z: 17, heading: -Math.PI / 2 }, { x: 27, z: 20.4, heading: -Math.PI / 2 }];

/** 住人の散歩道。createCircuits に、いまの3本の後ろへ足して渡す。 */
export const WIDE_LOOPS = [{ x: 22, z: -31, rx: 9, rz: 3 }, { x: -24, z: 31, rx: 6, rz: 2.5 }];

export type SpotKind = "tree" | "rock" | "bench";
/** 広げた外側の、休む所や目印。どこに立っても何かが近くにあるようにする。r は当たり判定の半径。 */
export const OUTER_SPOTS: (Point & { kind: SpotKind; r: number })[] = [
  { kind: "tree", x: -31, z: -31, r: 0.6 },
  { kind: "bench", x: -14, z: -37, r: 0.8 },
  { kind: "rock", x: 13, z: -38, r: 1.2 },
  { kind: "tree", x: 34, z: -28, r: 0.6 },
  { kind: "rock", x: -36, z: -11, r: 1.2 },
  { kind: "bench", x: -37, z: 15, r: 0.8 },
  { kind: "tree", x: -32.5, z: 34.5, r: 0.6 },
  { kind: "rock", x: -15, z: 38, r: 1.2 },
];

/** 固い物を置かない帯。half を広げると外へ移る、となりの町と川へつながる所。 */
export const KEEP_CLEAR: (Rect & { name: string })[] = [
  { name: "北の山への通路", minX: -6, maxX: 8, minZ: -WIDE_HALF, maxZ: -16 },
  { name: "草原への通路", minX: -6, maxX: 8, minZ: 21, maxZ: WIDE_HALF },
  { name: "西の船着き場への道", minX: -WIDE_HALF, maxX: -23, minZ: -7, maxZ: 3 },
];
