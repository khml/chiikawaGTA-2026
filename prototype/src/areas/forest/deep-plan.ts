// 120m四方に広げたときに、真ん中の60m四方の外へ足す物の配置。座標はエリアの中心から。描画に依存しない。
import {
  createCircuits, createNetwork, distanceToLine, networkOf, PARKING_OFFSET, polyline, type RoadNetwork,
} from "../../layout.ts";
import { type Landmark, scatter } from "../../scenery.ts";
import { VILLAGER_RADIUS } from "../../villagers.ts";
import type { Point } from "../../movement.ts";
import { TRUNK_RADIUS } from "./treehouse.ts";
import { PADS } from "./valley.ts";
import { DEEP_RADIUS, SPRING_RADIUS } from "./spring.ts";

export const DEEP_HALF = 60;
/** 今までの森の四角。足す物は、この外に置く。 */
const OLD_HALF = 30;

/** 通路の帯の、中心からの半分の幅。この中に固い物を置かない。 */
const CORRIDOR = 7;
/** 東の入口の帯と、里への北の帯。 */
export const inCorridor = ({ x, z }: Point, r = 0) =>
  (x + r > 21 && Math.abs(z - 1) - r < CORRIDOR) || (z - r < -16 && Math.abs(x - 8) - r < CORRIDOR);

/** 足す分かれ目。gate が町からの新しい入口、top が水車の里への新しい出口。 */
export const JUNCTIONS: Record<string, [number, number]> = {
  gate: [39, 1], se: [33, 32], s: [8, 40], sw: [-31, 32], w: [-39, 1], nw: [-31, -32], top: [8, -39], ne: [33, -33],
};
/** 足す道。area.ts の createNetwork へ、そのまま足せる形。 */
export const LINKS = [
  ["gate", "se", 1.5], ["se", "s", 1.5], ["s", "sw", 1.5], ["sw", "w", 1.5], ["w", "nw", 1.5], ["nw", "top", 1.5],
  ["top", "ne", 1.5], ["ne", "gate", 1.5],
  ["gate", "entry", 0], ["top", "north", 0], ["s", "south", 0],
] as const;
/** 広げた森の入口と、里への出口。 */
export const ENTRY = "gate";
export const EXITS = { north: "top" };

/** いまの道と、足す道をつないだ道。 */
export function deepNetwork(area: RoadNetwork) {
  const ends = Object.fromEntries(["entry", "north", "south"].map((id) => [id, [area.nodes[id].x, area.nodes[id].z]]));
  const added = createNetwork({ ...ends, ...JUNCTIONS }, [...LINKS]);
  return networkOf({ ...area.nodes, ...added.nodes }, [...area.roads, ...added.roads], area.passages);
}

const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);

export const TREEHOUSE = { x: -47, z: -18, face: facing(-47, -18, 0, 0) };
export const VALLEY = { x: -39, z: 40, r: 8 };
export const SPRING = { x: 44, z: 29 };

const bigtree = (x: number, z: number, r: number, type: number, turn: number) =>
  ({ kind: "bigtree", x, z, r, type, face: turn, color: "#6fa860" });
const boulder = (x: number, z: number, r: number) => ({ kind: "boulder", x, z, r, color: "#a9b79a" });

/** 大木と岩。area.landmarks へそのまま足せる形で、今の森の見た目が描く。 */
export const LANDMARKS: Landmark[] = [
  bigtree(42, -24, 1.5, 0, 1), bigtree(25, -46, 1.4, 1, 2.2), bigtree(-21, -46, 1.6, 2, 3.1), bigtree(-44, -36, 1.4, 1, 4),
  bigtree(-49, 17, 1.5, 0, 5.3), bigtree(-18, 48, 1.4, 2, 0.6), bigtree(21, 49, 1.5, 1, 1.9), bigtree(48, -12, 1.3, 2, 2.8),
  boulder(45, -39, 1.3), boulder(-7, -48, 1.2), boulder(-50, -1, 1.3), boulder(-22, 44, 1), boulder(-46, 44, 1.2), boulder(38, 47, 1.3),
  boulder(48, 14, 1.2), boulder(-3, 50, 1.1), boulder(-19, -44, 1),
];

/** 休む所（ベンチ代わりの切り株）。face は座る向き。 */
export const RESTS = ([[-20, -40], [22, 42], [-46, 9], [39, -33], [-9, 46], [19, -43]] as const)
  .map(([x, z]) => ({ x, z, r: 0.5, face: facing(x, z, 0, 0) }));

const trail = (points: [number, number][]) => polyline(points.map(([x, z]) => ({ x, z })));
/** 道から木の上の家、きのこの谷、泉へ歩く小道。車は通らない。 */
export const TRAILS = [
  trail([[-37.6, -16], [-41, -13.4], [-44.3, -13.7]]),
  trail([[-31, 32], [-34, 36], [-37, 39], [-39, 40]]),
  trail([[33, 32], [36, 31], [39.6, 29.5]]),
];

/** 住人の散歩道。泉のまわりと、谷の手前、北東の広場。 */
export const WALKS = createCircuits([
  { x: SPRING.x, z: SPRING.z, rx: 5.6, rz: 5.4 }, { x: -28, z: 45, rx: 3.5, rz: 2.6 }, { x: 26.5, z: -27, rx: 2.6, rz: 3.2 },
]);

/** 泉の水の深い所、木の上の家の幹、休む切り株。見た目は deep-view.js が描く。水辺の座る切り株は、座った子が押し出されないよう入れない。 */
export const deepSolids = [
  { x: TREEHOUSE.x, z: TREEHOUSE.z, r: TRUNK_RADIUS },
  { x: SPRING.x, z: SPRING.z, r: DEEP_RADIUS },
  ...RESTS.map(({ x, z, r }) => ({ x, z, r })),
];

/** 足す駐車場所。道の内側に停める。 */
export const parkingOf = ({ roadside }: RoadNetwork) =>
  ([["gate", "se", 0.4], ["sw", "w", 0.5], ["top", "ne", 0.45]] as const).map(([from, to, t]) => {
    const [a, b] = [1, -1].map((side) => roadside(from, to, t, side * PARKING_OFFSET));
    return Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z) ? a : b;
  });

/** 切り株や岩を置かない所。 */
const clearings = [
  { ...TREEHOUSE, r: 7.5 }, { ...SPRING, r: SPRING_RADIUS + 2.6 }, { ...VALLEY, r: VALLEY.r },
  ...PADS.map((p) => ({ x: VALLEY.x + p.x, z: VALLEY.z + p.z, r: 1 })), ...RESTS.map((p) => ({ ...p, r: 1.6 })),
  ...TRAILS.flatMap(({ points }) => points).map((p) => ({ ...p, r: 1.4 })),
];

/**
 * 外側に散らす木と苔の岩。今の森と同じ種類なので、まとめて描ける。
 * network は deepNetwork の値で、circuits は住人の道すべて。
 */
export function deepPlants(network: RoadNetwork, circuits: { points: Point[]; lengths: number[]; length: number }[], signs: (Point & { r: number })[]) {
  const taken = [...LANDMARKS, ...clearings, ...parkingOf(network).map((p) => ({ ...p, r: 2 })), ...signs.map((p) => ({ ...p, r: 1 }))];
  return scatter({ ...network, half: DEEP_HALF, circuits, landmarks: LANDMARKS }, [
    { kind: "wood", count: 170, r: 1, solid: 0.34 }, { kind: "toadstool", count: 40, r: 0.8, solid: 0.3 },
    { kind: "mossrock", count: 30, r: 0.7 },
  ], [...taken, { x: 0, z: 0, r: OLD_HALF }])
    .filter((p) => !inCorridor(p, p.r) && Math.max(Math.abs(p.x), Math.abs(p.z)) > OLD_HALF + p.r
      && (p.x ** 4 + p.z ** 4) ** 0.25 < DEEP_HALF - 6);
}

/** 分かれ道ごとの道しるべの形。字を読まなくても、どの分かれ道にいるかが分かる。 */
export const SIGN_SHAPES: Record<string, string> = {
  gate: "acorn", top: "mushroom", s: "leaf", entry: "star", north: "flower", south: "moon", west: "drop",
};

/** from の分かれ目から goal まで、道のりがいちばん短いときに、最初に通る分かれ目。from が goal なら null。 */
export function nextToward({ roads }: RoadNetwork, from: string, goal: string): string | null {
  const best: Record<string, number> = { [goal]: 0 };
  const via: Record<string, string> = {};
  const open = new Set([goal]);
  while (open.size) {
    const [here] = [...open].sort((a, b) => best[a] - best[b]);
    open.delete(here);
    for (const road of roads) {
      if (road.from !== here && road.to !== here) continue;
      const next = road.from === here ? road.to : road.from;
      const length = best[here] + polyline(road.points).length;
      if (length >= (best[next] ?? Infinity)) continue;
      best[next] = length;
      via[next] = here;
      open.add(next);
    }
  }
  return via[from] ?? null;
}

/** 分かれ目から道を少し進んだ方角。goal がその分かれ目なら、通路の向き out。 */
function headingToward(network: RoadNetwork, from: string, goal: string, out: number) {
  const next = nextToward(network, from, goal);
  if (!next) return out;
  const points = network.roadBetween(from, next);
  const ahead = points[Math.floor(points.length / 4)];
  return Math.atan2(ahead.x - points[0].x, ahead.z - points[0].z);
}

const SIGN_RADIUS = 0.3;

/** 分かれ目のそばの、道、散歩道、通路の帯、置物のどれにもかからない所。 */
function besideOf(network: RoadNetwork, id: string, taken: (Point & { r: number })[]) {
  const node = network.nodes[id];
  const things = [...taken, ...LANDMARKS, ...deepSolids];
  for (let reach = 3.6; reach < 11; reach += 0.4) {
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const p = { x: node.x + Math.sin(angle) * reach, z: node.z + Math.cos(angle) * reach };
      if (network.roadGap(p) > SIGN_RADIUS + 0.5 && !inCorridor(p, SIGN_RADIUS)
        && WALKS.every(({ points }) => distanceToLine(p, points) > SIGN_RADIUS + VILLAGER_RADIUS + 0.2)
        && things.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.r + SIGN_RADIUS + 0.8)) return p;
    }
  }
  throw new Error(`道しるべを置けない分かれ目です: ${id}`);
}

/**
 * 道しるべ。toEntrance と toVillage は、入口と里への通路へ向かう道の方角。
 * いまの森の置物、依頼の場所、散歩道は呼ぶ側が持つので、taken に円で渡す。
 */
export function signsOf(network: RoadNetwork, taken: (Point & { r: number })[] = []) {
  return Object.entries(SIGN_SHAPES).map(([id, shape]) => ({
    junction: id, shape, ...besideOf(network, id, taken), r: SIGN_RADIUS,
    toEntrance: headingToward(network, id, ENTRY, Math.PI / 2),
    toVillage: headingToward(network, id, EXITS.north, Math.PI),
  }));
}
