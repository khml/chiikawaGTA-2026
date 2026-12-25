// 草原と、となりの4つの町を1周する「町めぐりバス」の、走る線。進み方は bus.ts、遊びは features/tour-bus.js。
import type { Line, Stop } from "./bus.ts";
import { passageHalfAt, polyline } from "./layout.ts";
import type { Point } from "./movement.ts";
import { laneAlong, turnSegment } from "./traffic.ts";

interface TourArea { id: string; center: Point; half?: number; roadBetween(from: string, to: string): Point[]; passages: Point[][] }

/**
 * 通る分かれ目。草原は外周を進み、出口ごとに、となりの町へ寄って戻る。
 * 左側通行で時計回りにすると、町への出入りが左折だけになり、対向の車を横切らない。
 */
export const HUB_RING = ["north", "lane-north", "northeast", "lane-east", "east", "southeast", "south", "southwest", "west", "northwest", "north"];
const VISITS: Record<string, { id: string; ring: string[] }> = {
  north: { id: "field", ring: ["entry", "west", "northwest", "north", "northeast", "east", "entry"] },
  east: { id: "festival", ring: ["entry", "northwest", "north", "northeast", "southeast", "south", "southwest", "entry"] },
  south: { id: "beach", ring: ["entry", "northeast", "southeast", "middle", "southwest", "northwest", "entry"] },
  west: { id: "forest", ring: ["gate", "entry", "south", "southwest", "west", "northwest", "north", "entry", "gate"] },
};

/** 広い通路の線は草原の側でも左へ寄ったままなので、つながる環状の道の側で曲がり始めを遠くしないと、曲がりがきつくなる。 */
const GATE_EASE = 0.5;

/** 1周が長いので、草原のバスより少し速く走る。bus.ts の見通しの距離で止まりきれる速さまで。 */
export const TOUR_SPEED = 5;

/** 停まる順。x, z は町の中心から。草原のバス停（outskirts.ts）と離し、2台が同じ所で待ち合わないようにする。 */
const STOPS = [
  { id: "tour-field", town: "field", name: "草むしりの野原", x: 4.7, z: 28.8, heading: Math.PI },
  { id: "tour-north", town: "meadow", name: "まんなか町の北口", x: 6.5, z: -39.8, heading: Math.PI / 2 },
  { id: "tour-festival", town: "festival", name: "お祭り広場", x: -32.2, z: 4.7, heading: Math.PI / 2 },
  { id: "tour-beach", town: "beach", name: "海辺", x: -4.7, z: -27.6, heading: 0 },
  { id: "tour-south", town: "meadow", name: "まんなか町の南口", x: -6.8, z: 42, heading: -1.64 },
  { id: "tour-forest", town: "forest", name: "大きな森", x: 27.9, z: -2.7, heading: -Math.PI / 2 },
];

/** 乗り場の、世界の場所と、ある町（town）。 */
export const tourStops = (areas: Pick<TourArea, "id" | "center">[]): (Stop & { heading: number, town: string })[] => STOPS.map(({ x, z, ...stop }) => {
  const { center } = areas.find(({ id }) => id === stop.town);
  return { ...stop, x: x + center.x, z: z + center.z };
});

const pairs = (names: string[]) => names.slice(1).map((to, i) => [names[i], to]);

/** 5つの町をつなぐ、閉じた線。1つでも町か道が欠けていれば null。areas は世界の座標に置いたもの。 */
export function tourLine(areas: TourArea[]): Line | null {
  const [hub] = areas;
  const towns = Object.values(VISITS).map(({ id }) => areas.find((area) => area.id === id));
  if (hub.id !== "meadow" || towns.some((town) => !town)) return null;
  const lanes = pairs(HUB_RING).flatMap(([from, to]) => {
    const visit = VISITS[from];
    const road = laneAlong(hub.roadBetween(from, to), { early: visit ? GATE_EASE : 0, late: VISITS[to] ? GATE_EASE : 0 });
    if (!visit) return [road];
    const town = areas.find(({ id }) => id === visit.id);
    const [passage] = town.passages;
    const { x, z } = town.center;
    // 道の真ん中を向かいから走ってくる車と、すれ違えるようにする
    const wide = { offsetAt: (p: Point) => passageHalfAt(town, { x: p.x - x, z: p.z - z }) / 2 };
    return [laneAlong(passage, wide), ...pairs(visit.ring).map(([a, b]) => laneAlong(town.roadBetween(a, b))), laneAlong([...passage].reverse(), wide), road];
  });
  const points = lanes.flatMap((lane, i) => [...lane.points, ...turnSegment(lane, lanes[(i + 1) % lanes.length]).points.slice(1, -1)]);
  return polyline([...points, points[0]]);
}
