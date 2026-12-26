// 90m四方に広げた里の、真ん中の60m四方の外へ足す物と、石がまの配置。座標は里の中心から。描画に依存しない。
import { createNetwork, networkOf, PARKING_OFFSET, type RoadNetwork } from "../../layout.ts";
import type { Circle, Point } from "../../movement.ts";
import { type Landmark, scatter, type Plant } from "../../scenery.ts";
import type { Line } from "../../layout.ts";

export const FARM_HALF = 45;
/** 広げる前の里の四角。足す物は、石がまのまわりを除いて、この外に置く。 */
export const OLD_HALF = 30;
export const ENTRY = "gate";

/** いまの道に、南の入口から西と北を回って東へ戻る道を足す。東は水路が川へ抜けるので、道で閉じない。 */
export function farmNetwork(area: RoadNetwork) {
  const { entry, west, north, east } = area.nodes;
  const kept = Object.fromEntries(Object.entries({ entry, west, north, east }).map(([id, { x, z }]) => [id, [x, z]]));
  const added = createNetwork({
    ...kept, gate: [entry.x, 35], sw: [-25, 28], w: [-28.5, 0], nw: [-25, -28], top: [north.x, -30], ne: [25, -27],
  }, [
    ["gate", "sw", 1.5], ["sw", "w", 1.5], ["w", "nw", 1.5], ["nw", "top", 1], ["top", "ne", 1], ["ne", "east", 0],
    ["gate", "entry", 0], ["top", "north", 0], ["w", "west", 0],
  ]);
  return networkOf({ ...area.nodes, ...added.nodes }, [...area.roads, ...added.roads], area.passages);
}

/** 季節で色の変わる花畑と、うねのある茶畑。通り抜けられる。 */
export const GARDEN = { minX: -15, maxX: 12, minZ: -39, maxZ: -33.6 };
export const TEA = { minX: -39.6, maxX: -32.6, minZ: -14, maxZ: 14 };
const inside = ({ minX, maxX, minZ, maxZ }: typeof GARDEN, p: Point, r: number) => p.x > minX - r && p.x < maxX + r && p.z > minZ - r && p.z < maxZ + r;

export type Crop = "flower" | "tea";
/** 摘む所。印を出し、摘むとしばらく休む。 */
export const PATCHES: (Point & { crop: Crop })[] = [
  { crop: "flower", x: -11, z: -36 }, { crop: "flower", x: -1.5, z: -36 }, { crop: "flower", x: 8, z: -36 },
  { crop: "tea", x: -36.55, z: -9 }, { crop: "tea", x: -36.55, z: 0 }, { crop: "tea", x: -36.55, z: 9 },
];

/** 石がま。焼き口は face の向き。水車小屋の西どなりにある。 */
export const OVEN = { x: -8.6, z: -5, r: 1.3, face: 0.55 };
/** 石がまの前の、焼く所。 */
export const BAKE_SPOT = { x: OVEN.x + Math.sin(OVEN.face) * 2.2, z: OVEN.z + Math.cos(OVEN.face) * 2.2 };
const TABLE = { x: -11.6, z: -5.2, r: 0.7 };
/** 粉をひく所。水車小屋の戸の横で、部屋へ入る所と重ならない。 */
export const GRIND_SPOT = { x: -5.2, z: -1.6 };

const house = (x: number, z: number, face: number, color: string): Landmark => ({ kind: "house", x, z, face, color, r: 1.6 });
export const LANDMARKS: Landmark[] = [
  house(19, -35, 0, "#f7b27a"), house(34, 14, -Math.PI / 2, "#9fd0b0"), house(-14, 37, Math.PI, "#f3a6b4"),
  { kind: "bench", x: -31.8, z: -18, r: 0.7, face: 0.8 }, { kind: "bench", x: 24, z: 34, r: 0.7, face: Math.PI },
  { kind: "scarecrow", x: -36, z: 16.5, r: 0.5, face: 1.2 }, { kind: "scarecrow", x: -2, z: -39.9, r: 0.5, face: 0.2 }, { kind: "cart", x: -32.4, z: 21.6, r: 0.8, face: 1 },
  ...[[-16.5, -34], [13.5, -34], [-32, -15], [-5, 38], [31, -21], [-6.6, -6.8]].map(([x, z]) => ({ kind: "lantern", x, z, r: 0.2, face: 0 })),
];

/** まとめて1つの形で描く小物。 */
export const PROPS = [
  { kind: "tub", x: -30.5, z: -31, r: 0.5 },
  { kind: "hive", x: 33, z: -14, r: 0.5 }, { kind: "hive", x: 34.6, z: -11.6, r: 0.5 }, { kind: "hive", x: 33, z: -9.2, r: 0.5 },
  { kind: "hay", x: 34, z: -3, r: 1 }, { kind: "hay", x: -23, z: 34, r: 1 }, { kind: "hay", x: -20.4, z: 35.2, r: 1 }, { kind: "hay", x: 34, z: 6.5, r: 1 },
  { kind: "tub", x: 22.4, z: -33.6, r: 0.5 }, { kind: "tub", x: 31.4, z: 11.4, r: 0.5 },
  { kind: "tub", x: 20, z: 36, r: 0.5 }, { kind: "tub", x: -11.2, z: 36.4, r: 0.5 },
  { kind: "tub", x: -31.9, z: -1.5, r: 0.5 },
  { kind: "table", ...TABLE },
];

export const farmSolids: Circle[] = [
  { x: OVEN.x, z: OVEN.z, r: OVEN.r }, ...[...LANDMARKS, ...PROPS].map(({ x, z, r }) => ({ x, z, r })),
];

/** 畑を手伝う住人の持ち場と、依頼の始まる所。 */
export const FARMER = { x: 15, z: -35.4, face: 0 };
export const FARMER_START = { x: 14.6, z: -33.4 };

export const parkingOf = ({ roadside }: RoadNetwork) => ([["sw", "w", 0.45], ["top", "ne", 0.55]] as const).map(([from, to, t]) => {
  const [a, b] = [1, -1].map((side) => roadside(from, to, t, side * PARKING_OFFSET));
  return Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) ? a : b;
});

/** 真ん中の木を散らすときに、石がまのまわりを空ける。 */
export const bakeryClear = [
  { ...OVEN, r: 2 }, { ...BAKE_SPOT, r: 1.4 }, { ...TABLE, r: 1.4 }, { ...GRIND_SPOT, r: 1.2 }, { x: -6.6, z: -6.8, r: 0.6 },
];

/** 外側の木と茂み。taken は、ふさいではいけない所。 */
export function farmPlants(network: RoadNetwork, circuits: Line[], taken: Circle[]): Plant[] {
  return scatter({ ...network, half: FARM_HALF, circuits, landmarks: LANDMARKS }, [
    { kind: "tree", count: 46, r: 1, solid: 0.4 }, { kind: "bush", count: 28, r: 0.8 }, { kind: "rock", count: 14, r: 0.55 },
  ], [...taken, ...PROPS, { ...FARMER, r: 1.4 }, { ...FARMER_START, r: 1.4 }, { x: 0, z: 0, r: 24 }])
    .filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > OLD_HALF - 2 && !inside(GARDEN, p, p.r) && !inside(TEA, p, p.r)
      && (p.x ** 4 + p.z ** 4) ** 0.25 < FARM_HALF - 6 && !(p.z > 24 && Math.abs(p.x - network.nodes.entry.x) < 7 + p.r));
}
