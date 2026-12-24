// 90m四方に広げたときに、外側へ足す物の配置。座標はエリアの中心から。描画に依存しない。
import {
  createCircuits, createNetwork, networkOf, PARKING_OFFSET, polyline, type RoadNetwork,
} from "../../layout.ts";

export const PARK_HALF = 45;

/** face は、中心から乗り場を見た向き。広場の中心を向く。 */
export const CAROUSEL = { x: 29, z: -12, face: Math.atan2(0.5 - 29, -0.5 + 12) };

/** 足す分かれ目と道。area.ts の createNetwork へ、そのまま足せる形。 */
export const JUNCTIONS: Record<string, [number, number]> = {
  parkNorth: [32, -28], parkEast: [37.5, 1], parkSouth: [32, 28],
};
export const LINKS = [
  ["northeast", "parkNorth", 1], ["parkNorth", "parkEast", 1.5], ["parkEast", "parkSouth", 1.5], ["parkSouth", "southeast", 1],
] as const;

/** 北、西、南を回る遊歩道。車は通らない。 */
export const PROMENADE = polyline([
  [32, -28], [18, -34], [0, -36], [-18, -35], [-31, -29], [-36, -14], [-37, 1], [-36, 15], [-31, 29],
  [-18, 35], [0, 36], [18, 34], [32, 28],
].map(([x, z]) => ({ x, z })));

const at = ([x, z]: number[]) => ({ x, z });

/** 通りの明かりの柱。 */
export const LAMPS = [
  [24.5, -28.5], [12, -37], [-4, -37.8], [-19, -37], [-32.5, -31], [-38.2, -17], [-39, -7], [-39, 9],
  [-37.5, 21], [-30, 32], [-17, 37], [-3, 38], [11, 37.5], [24.5, 29],
  [31.3, -20], [34.3, 2], [31.6, 19.8],
].map(at).map((p) => ({ ...p, r: 0.18 }));

/** 休む所（ベンチ）。face は座る向きで、近くの通りを向く。 */
export const RESTS = ([
  [8, -32.5], [-12, -32.5], [-32, -21], [-32.5, 9], [-25, 28], [-8, 32.5], [15, 31], [26, 17],
] as [number, number][]).map(([x, z]) => {
  const near = PROMENADE.points.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
  return { x, z, r: 0.8, face: Math.atan2(near.x - x, near.z - z) };
});

/** 住人の散歩道。 */
export const WALKS = createCircuits([
  { x: 27, z: 9, rx: 2.4, rz: 3.6 }, { x: -29, z: -12, rx: 3, rz: 5 }, { x: 2, z: 30, rx: 5, rz: 2.2 }, { x: -2, z: -30, rx: 5, rz: 2.2 },
]);

/** いまの道と、足す道をつないだ道。 */
export function parkNetwork(area: RoadNetwork) {
  const ends = Object.fromEntries(["northeast", "southeast"].map((id) => [id, [area.nodes[id].x, area.nodes[id].z]]));
  const added = createNetwork({ ...ends, ...JUNCTIONS }, [...LINKS]);
  return networkOf({ ...area.nodes, ...added.nodes }, [...area.roads, ...added.roads], area.passages);
}

/** 足す駐車場所。道の内側に停める。 */
export const parkingOf = ({ roadside }: RoadNetwork) =>
  [roadside("parkNorth", "parkEast", 0.85, -PARKING_OFFSET), roadside("parkEast", "parkSouth", 0.38, -PARKING_OFFSET)];
