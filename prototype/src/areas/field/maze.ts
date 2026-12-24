// 花の迷路の形と、抜けるまでの時間。描画に依存しない。座標はエリアの中心が原点。
import type { Box, Point, Rect } from "../../movement.ts";
import type { Drawer } from "../../drawer.ts";

/** 升の間隔と垣根の厚さ。差し引いた通路の幅は、スティックで曲がれる1.8m以上にする。 */
export const CELL = 2.4;
export const WALL = 0.5;
/** 背の低い子（高さ約1.25m）の頭も、後ろからの視点も隠れない高さ。 */
export const HEDGE_HEIGHT = 0.75;

/** 上が北。升は横3文字で、外周の切れ目のうち西が入口、東が出口。 */
export const MAZE_MAP = [
  "+--+--+--+--+--+--+--+",
  "      |     |     |  |",
  "+--+  +  +  +  +  +  +",
  "|  |     |     |     |",
  "+  +--+--+--+--+--+  +",
  "|        |  |        |",
  "+  +--+  +  +  +--+--+",
  "|     |     |        |",
  "+  +  +--+--+--+--+  +",
  "|  |                  ",
  "+--+--+--+--+--+--+--+",
];
export const MAZE_COLUMNS = (MAZE_MAP[0].length - 1) / 3;
export const MAZE_ROWS = (MAZE_MAP.length - 1) / 2;
// 出入り口から外へ出た所の、升の端からの距離
const STEP_OUT = 1.4;
/** 出入り口の幅。通路のまま（1.9m）だと車（幅1.7m）の鼻先が入るので、両わきから狭める。 */
export const GATE = 1.5;
// 仲間が中で待つ人を待つ所。入口の正面は「外へ出る」の行き先なので空ける
const WAITING = [[-0.8, -1.5], [-0.8, 1.5], [-2.1, 0], [-2.1, -1.5], [-2.1, 1.5]];
// 垣根の厚さの半分と体の幅。これだけ離れると、垣根に触れずに立てる
const CLEAR_OF_HEDGE = 0.7;

/** 続いた垣根は1本にまとめる。当たり判定と見た目の数を減らし、継ぎ目に体が引っかからないようにする。 */
function wallsOf({ x, z }: Point): Box[] {
  const half = WALL / 2;
  const box = (x1: number, z1: number, x2: number, z2: number): Box =>
    ({ minX: x + x1 - half, maxX: x + x2 + half, minZ: z + z1 - half, maxZ: z + z2 + half });
  const runs = (count: number, filled: (i: number) => boolean) => {
    const found: [number, number][] = [];
    for (let i = 0; i < count; i++) {
      if (!filled(i)) continue;
      if (i && filled(i - 1)) found.at(-1)[1] = i + 1;
      else found.push([i, i + 1]);
    }
    return found;
  };
  const across = Array.from({ length: MAZE_ROWS + 1 }, (_, row) =>
    runs(MAZE_COLUMNS, (i) => MAZE_MAP[row * 2][i * 3 + 1] === "-").map(([a, b]) => box(a * CELL, row * CELL, b * CELL, row * CELL)));
  const down = Array.from({ length: MAZE_COLUMNS + 1 }, (_, column) =>
    runs(MAZE_ROWS, (i) => MAZE_MAP[i * 2 + 1][column * 3] === "|").map(([a, b]) => box(column * CELL, a * CELL, column * CELL, b * CELL)));
  return [...across.flat(), ...down.flat()];
}

/** 出入り口。at は開いた辺の真ん中、outside は外へ出た所。 */
export interface Gate { at: Point; outside: Point; heading: number }
export interface Maze { rect: Rect; walls: Box[]; entrance: Gate; exit: Gate }

/** 北西の角が origin の迷路。 */
export function mazeAt(origin: Point): Maze {
  const rect = { minX: origin.x, maxX: origin.x + MAZE_COLUMNS * CELL, minZ: origin.z, maxZ: origin.z + MAZE_ROWS * CELL };
  const gate = (column: number, x: number, out: number): Gate => {
    const row = Array.from({ length: MAZE_ROWS }, (_, i) => i).find((i) => MAZE_MAP[i * 2 + 1][column * 3] !== "|");
    const z = origin.z + (row + 0.5) * CELL;
    return { at: { x, z }, outside: { x: x + out * STEP_OUT, z }, heading: Math.atan2(out, 0) };
  };
  const entrance = gate(0, rect.minX, -1);
  const exit = gate(MAZE_COLUMNS, rect.maxX, 1);
  const jambs = [entrance, exit].flatMap(({ at }) => [-1, 1].map((side) => {
    const [a, b] = [at.z + (side * GATE) / 2, at.z + (side * (CELL - WALL)) / 2];
    return { minX: at.x - WALL / 2, maxX: at.x + WALL / 2, minZ: Math.min(a, b), maxZ: Math.max(a, b) };
  }));
  return { rect, walls: [...wallsOf(origin), ...jambs], entrance, exit };
}

export const insideMaze = ({ rect }: Maze, { x, z }: Point) => x > rect.minX && x < rect.maxX && z > rect.minZ && z < rect.maxZ;

/** p が迷路の中なら、いちばん近い辺の外へ出した所。 */
export function outOfMaze({ rect }: Maze, p: Point): Point {
  const { minX, maxX, minZ, maxZ } = rect;
  if (!(p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ)) return p;
  const exits = [
    { x: minX - CLEAR_OF_HEDGE, z: p.z }, { x: maxX + CLEAR_OF_HEDGE, z: p.z },
    { x: p.x, z: minZ - CLEAR_OF_HEDGE }, { x: p.x, z: maxZ + CLEAR_OF_HEDGE },
  ];
  const far = (q: Point) => Math.hypot(q.x - p.x, q.z - p.z);
  return exits.reduce((best, q) => (far(q) < far(best) ? q : best));
}

/**
 * 付いてくる仲間の行き先。道を探さずに真っすぐ追うので、中へ連れて行くと垣根の裏に取り残される。
 * leader が中にいる間は入口の外で待たせ、ふだんも行き先を迷路の中にしない。
 */
export function companionSlots(maze: Maze, leader: Point, slots: Point[]): Point[] {
  if (!insideMaze(maze, leader)) return slots.map((slot) => outOfMaze(maze, slot));
  const { outside } = maze.entrance;
  return slots.map((_, i) => ({ x: outside.x + WAITING[i % WAITING.length][0], z: outside.z + WAITING[i % WAITING.length][1] }));
}

export type MazeEvent = { type: "start" } | { type: "finish"; seconds: number } | { type: "left" };

const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z) < CELL;

/** 入口から入って出口から出るまでを測る。ほかの出入りは数えない。 */
export class MazeRun {
  maze: Maze;
  running = false;
  seconds = 0;
  private inside: boolean | null = null;

  constructor(maze: Maze) {
    this.maze = maze;
  }

  /** p は操作中の子の場所。歩いていない（車や空）ときは null で、途中の計測をやめる。 */
  update(dt: number, p: Point | null): MazeEvent | null {
    if (!p) return this.quit();
    const inside = insideMaze(this.maze, p);
    const was = this.inside;
    this.inside = inside;
    if (this.running) this.seconds += dt;
    if (was === null || was === inside) return null;
    if (inside) {
      if (!near(p, this.maze.entrance.at)) return null;
      this.running = true;
      this.seconds = 0;
      return { type: "start" };
    }
    if (!this.running) return null;
    this.running = false;
    return near(p, this.maze.exit.at) ? { type: "finish", seconds: this.seconds } : { type: "left" };
  }

  /** 計測をやめる。外へ運んだり、乗り物に乗ったりした場所の変化は、出入りに数えない。 */
  quit(): MazeEvent | null {
    this.inside = null;
    if (!this.running) return null;
    this.running = false;
    return { type: "left" };
  }
}

/** いちばんの記録。 */
export class MazeBook {
  best: number | null;
  private drawer: Drawer;

  constructor(drawer: Drawer) {
    this.drawer = drawer;
    const saved = drawer.read()?.best;
    this.best = Number.isFinite(saved) && saved > 0 ? saved : null;
  }

  /** 新記録なら残して true。 */
  finished(seconds: number) {
    if (this.best !== null && seconds >= this.best) return false;
    this.best = seconds;
    this.drawer.write({ best: seconds });
    return true;
  }
}
