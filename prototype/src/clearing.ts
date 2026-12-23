// 描画に依存しない、仲間が立ち止まってよい場所と、遊べる広さの決まり。
import { HALF_SIZE, ROAD_WIDTH } from "./layout.js";
import type { Circle, Obstacle, Point } from "./movement.ts";

/** 細長い遊び場。dir は奥行きの向き、half は幅の半分。 */
export interface Field extends Point { dir: Point; length: number; half: number }
export type FieldShape = Pick<Field, "length" | "half">;
type Frame = Point & { dir: Point };
interface BusyArea {
  center?: Point; missions?: { start: Point }[]; residents?: Point[]; meals?: Point[];
  shop?: Point; notice?: Point;
}
interface AreaWithRoads { center: Point; distanceToRoad(p: Point): number }

const BODY = 0.36;
// 道の端で止まっても、車の端に触れない余裕
const SHOULDER = 0.3;
const SAMPLE = 0.6;
const HEADINGS = 8;
const REACH = [0, 2, 4, 6, 8, 10, 13, 16, 20];

/** 立ち止まると邪魔になる所。扉、依頼の印と住人、店、掲示板、食事の場所、停めた車のまわり。 */
export function keepOutOf({ areas, doors, cars }: { areas: BusyArea[]; doors: Point[]; cars: { circles: Circle[] }[] }): Circle[] {
  const spots = (list: (Point | undefined)[], r: number) => list.filter(Boolean).map(({ x, z }) => ({ x, z, r }));
  return [
    ...spots(doors, 2),
    ...areas.flatMap(({ center = { x: 0, z: 0 }, missions = [], residents = [], shop, notice, meals = [] }) => [
      ...spots(missions.map((m) => m.start), 2),
      ...spots(residents.map((o) => ({ x: o.x + center.x, z: o.z + center.z })), 2.4),
      ...spots([shop, notice], 2),
      ...spots(meals.map((o) => ({ x: o.x + center.x, z: o.z + center.z })), 1.6),
    ]),
    ...cars.flatMap((car) => car.circles.map(({ x, z, r }) => ({ x, z, r: r + 0.8 }))),
  ];
}

const touches = (o: Obstacle, p: Point) => ("r" in o
  ? Math.hypot(p.x - o.x, p.z - o.z) < o.r + BODY
  : Math.hypot(p.x - Math.max(o.minX, Math.min(p.x, o.maxX)), p.z - Math.max(o.minZ, Math.min(p.z, o.maxZ))) < BODY);

/** p で立ち止まっても、車と依頼と出入りの邪魔にならないかを答える関数を作る。通路は車の通り道なので含めない。 */
export function makeClear({ world, obstacles, keepOut }: {
  world: { areaAt(p: Point): AreaWithRoads | null | undefined }; obstacles: Obstacle[]; keepOut: Circle[];
}) {
  return (p: Point) => {
    const area = world.areaAt(p);
    if (!area) return false;
    const { x, z } = area.center;
    if (Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) > HALF_SIZE - 1) return false;
    if (area.distanceToRoad(p) < ROAD_WIDTH / 2 + SHOULDER) return false;
    return !keepOut.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r) && !obstacles.some((o) => touches(o, p));
  };
}

/** 遊び場の中の点。along は奥行き、across は横で、中心が 0。 */
export const pointIn = ({ x, z, dir }: Frame, along: number, across = 0): Point =>
  ({ x: x + dir.x * along + dir.z * across, z: z + dir.z * along - dir.x * across });

export const localIn = ({ x, z, dir }: Frame, p: Point) =>
  ({ along: (p.x - x) * dir.x + (p.z - z) * dir.z, across: (p.x - x) * dir.z - (p.z - z) * dir.x });

const steps = (from: number, to: number) => {
  const count = Math.ceil((to - from) / SAMPLE);
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
};

/**
 * from の近くで、全体が空いている細長い遊び場を探す。shapes は広い順の { length, half }。
 * 近い所と、向いている heading に近い向きを先に試す。無ければ null。
 */
export function findField(isClear: (p: Point) => boolean, from: Point, shapes: FieldShape[], heading = 0): Field | null {
  const turns = Array.from({ length: HEADINGS }, (_, i) => Math.ceil(i / 2) * (i % 2 ? 1 : -1));
  for (const { length, half } of shapes) {
    for (const reach of REACH) {
      for (let k = 0; k < (reach ? HEADINGS : 1); k++) {
        const angle = (k / HEADINGS) * Math.PI * 2;
        const center = { x: from.x + Math.sin(angle) * reach, z: from.z + Math.cos(angle) * reach };
        for (const turn of turns) {
          const a = heading + (turn * Math.PI * 2) / HEADINGS;
          const field = { ...center, dir: { x: Math.sin(a), z: Math.cos(a) }, length, half };
          if (steps(-length / 2, length / 2).every((along) => steps(-half, half).every((across) => isClear(pointIn(field, along, across))))) {
            return field;
          }
        }
      }
    }
  }
  return null;
}
