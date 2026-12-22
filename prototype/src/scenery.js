// 描画に依存しない、草原に置く物の種類と場所。
import {
  CIRCUITS, distanceToLine, distanceToRoad, HALF_SIZE, PARKING, ROAD_WIDTH, roadside, SHOP,
} from "./layout.js";
import { MISSIONS } from "./missions.js";
import { resolvePosition } from "./movement.js";
import { VILLAGER_RADIUS } from "./villagers.js";

const HOUSE_RADIUS = 1.6;
const ARCH = roadside("B", "E", 0.45);
export const ARCH_HALF_WIDTH = 2.7;

export const LANDMARKS = [
  { kind: "pudding", x: -9, z: -8.8, r: 3 },
  { kind: "table", x: -2.6, z: -3.4, r: 0.85 },
  { kind: "stall", x: 12.6, z: -3.3, r: 1.1 },
  { kind: "taiyaki", x: 7.6, z: -14.4, r: 1.2 },
  { kind: "hut", x: SHOP.x, z: SHOP.z + 2.3, r: 1.9 },
  ...[
    [-15.8, -12.6, "#f3a6b4", 0.35], [16, -14.6, "#8fc3e6", 0.2], [16.6, 5, "#f5cd6b", 3.0],
    [5.4, 15.6, "#a9c98b", 0.4], [-15.3, -1.9, "#c3aee6", -1.4],
  ].map(([x, z, color, face]) => ({ kind: "house", x, z, r: HOUSE_RADIUS, color, face })),
];

export const POND = { x: -10.5, z: 10.9, rx: 4.2, rz: 2.9 };
export const LOG = { x: -3, z: 6.3, heading: -0.4, length: 3.4, r: 0.5 };

const golden = (i) => i * 2.39996;
const roadGap = (p) => distanceToRoad(p) - ROAD_WIDTH / 2;

/** 道、散歩道、目的地などをふさがずに、半径 r の物を置けるか。 */
function isFree(p, r, taken) {
  const spots = [
    { x: -0.5, z: -0.3, r: 3 }, { ...SHOP, r: 2 }, ...PARKING.map((q) => ({ ...q, r: 2 })),
    { ...LOG, r: 2.2 }, { x: POND.x, z: POND.z, r: 4.6 }, { x: ARCH.x, z: ARCH.z, r: 3.4 },
    ...MISSIONS.flatMap(({ start, stages }) => [start, ...stages.flatMap((s) => s.targets)])
      .map((t) => ({ ...t, r: 1.3 })),
  ];
  return roadGap(p) > r + 0.45
    && CIRCUITS.every(({ points }) => distanceToLine(p, points) > r + VILLAGER_RADIUS + 0.2)
    && [...LANDMARKS, ...spots, ...taken].every((o) => Math.hypot(o.x - p.x, o.z - p.z) > r + o.r + 0.5);
}

/** 町を囲む茂み。柵の代わりに、ここから先へは行けないことを示す。 */
const HEDGE = Array.from({ length: 66 }, (_, i) => {
  const angle = (i / 66) * Math.PI * 2;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const reach = (HALF_SIZE - 2.4) / (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** 0.25;
  return { kind: "bush", x: c * reach, z: s * reach, r: 1.75 + 0.35 * Math.sin(i * 2.7), turn: golden(i), solid: 1.6 };
});

function scatter() {
  const placed = [];
  const kinds = [
    { kind: "tree", count: 26, r: 0.95, solid: 0.32 }, { kind: "bush", count: 22, r: 1 },
    { kind: "stump", count: 9, r: 0.45 }, { kind: "rock", count: 10, r: 0.4 },
  ];
  for (const { kind, count, r, solid } of kinds) {
    for (let i = 1, left = count; left > 0 && i < 1500; i++) {
      // 毎回同じ町になるよう、乱数ではなく黄金角で散らす
      const reach = 25 * Math.sqrt(i / 1500 + ((i * 7919 + count * 131) % 1500) / 1700);
      const p = { x: Math.cos(golden(i * 3 + count)) * reach, z: Math.sin(golden(i * 3 + count)) * reach };
      const size = r * (0.85 + ((i * 13) % 7) * 0.05);
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 24.6 || !isFree(p, size, placed)) continue;
      placed.push({ kind, ...p, r: size, turn: golden(i), solid: solid ?? size * 0.92 });
      left--;
    }
  }
  return placed;
}

export const PLANTS = [...HEDGE, ...scatter()];

const across = (count, half) => Array.from({ length: count }, (_, i) => -half + (2 * half * i) / (count - 1));

// 丸い物は円で、細長い物は円を並べて近似する
export const OBSTACLES = [
  ...PLANTS.map(({ x, z, solid }) => ({ x, z, r: solid })),
  ...LANDMARKS.filter(({ kind }) => kind !== "hut").map(({ x, z, r }) => ({ x, z, r })),
  { minX: SHOP.x - 1.7, maxX: SHOP.x + 1.7, minZ: SHOP.z + 1.3, maxZ: SHOP.z + 3.3 },
  ...across(4, POND.rx - 2.1).flatMap((dx) => across(2, 0.75).map((dz) => ({ x: POND.x + dx, z: POND.z + dz, r: 2.1 }))),
  ...across(5, LOG.length / 2 - LOG.r).map((d) => ({
    x: LOG.x + Math.sin(LOG.heading) * d, z: LOG.z + Math.cos(LOG.heading) * d, r: LOG.r,
  })),
  ...[-1, 1].map((side) => ({
    x: ARCH.x + Math.cos(ARCH.heading) * ARCH_HALF_WIDTH * side,
    z: ARCH.z - Math.sin(ARCH.heading) * ARCH_HALF_WIDTH * side,
    r: 0.22,
  })),
];

/** from から to へまっすぐ歩けるか。道を渡るのはよいが、道の上を行き先にはできない。 */
export function isOpenPath(from, to, obstacles) {
  if (roadGap(to) < 0.5 || Math.max(Math.abs(to.x), Math.abs(to.z)) > HALF_SIZE - 5) return false;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.25);
  return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) => {
    const p = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    const q = resolvePosition(p, obstacles, HALF_SIZE);
    // 足元の物に触れた所からも歩き出せるよう、最初の少しは大目に見る
    return Math.hypot(p.x - q.x, p.z - q.z) < (t * steps <= 2 ? 0.3 : 0.01);
  });
}

export { ARCH };
