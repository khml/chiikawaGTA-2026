// 描画に依存しない、植物などの置き方。
import { distanceToLine, HALF_SIZE, halfOf, outward, ROAD_WIDTH } from "./layout.js";
import { resolvePosition, square } from "./movement.ts";
import { VILLAGER_RADIUS } from "./villagers.ts";

/** 通路の中心から、両側の茂みまで。幅を広げた通路の道（layout.js の PASSAGE_ROAD_HALF）の外に歩く所を残す。 */
export const PASSAGE_HALF = 7;

const golden = (i) => i * 2.39996;
const roadGap = (area, p) => area.distanceToRoad(p) - ROAD_WIDTH / 2;

/**
 * エリアを囲む茂み。柵の代わりに、ここから先へは行けないことを示す。
 * half を書いたエリアは、同じ値をここと passageHedge にも渡す。
 */
export const hedge = (half = HALF_SIZE) => {
  // 広いエリアでも茂みの間にすき間ができないよう、数を周の長さに合わせる
  const count = Math.round((66 * (half - 2.4)) / (HALF_SIZE - 2.4));
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const reach = (half - 2.4) / (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** 0.25;
    // 形は茂みと同じだが、壊れるとエリアの外へ出られるので、当たり判定では区別する
    return { kind: "bush", fence: true, x: c * reach, z: s * reach, r: 1.75 + 0.35 * Math.sin(i * 2.7), turn: golden(i), solid: 1.6 };
  });
};

/** 名所などの当たり判定。breaks（壊れやすさの名前）を書いた物だけ、見分けるための id と kind も渡す。 */
export const solidsOf = (marks) => marks.map(({ x, z, r, id, kind, breaks }) =>
  (breaks ? { x, z, r, id, kind, fragility: breaks } : { x, z, r }));

/** 道、散歩道、名所、clear の円をふさがずに、kinds の物を散らす。 */
export function scatter(area, kinds, clear) {
  const isFree = (p, r, taken) => roadGap(area, p) > r + 0.45
    && area.circuits.every(({ points }) => distanceToLine(p, points) > r + VILLAGER_RADIUS + 0.2)
    && [...area.landmarks, ...clear, ...taken].every((o) => Math.hypot(o.x - p.x, o.z - p.z) > r + o.r + 0.5);
  const inner = halfOf(area) - 5;
  const placed = [];
  for (const { kind, count, r, solid } of kinds) {
    for (let i = 1, left = count; left > 0 && i < 1500; i++) {
      // 毎回同じ景色になるよう、乱数ではなく黄金角で散らす
      const reach = inner * Math.sqrt(i / 1500 + ((i * 7919 + count * 131) % 1500) / 1700);
      const p = { x: Math.cos(golden(i * 3 + count)) * reach, z: Math.sin(golden(i * 3 + count)) * reach };
      const size = r * (0.85 + ((i * 13) % 7) * 0.05);
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) > inner - 0.4 || !isFree(p, size, placed)) continue;
      placed.push({ kind, ...p, r: size, turn: golden(i), solid: solid ?? size * 0.92 });
      left--;
    }
  }
  return placed;
}

/** -half から half までを等分した count 個の値。細長い物を円の並びで近似するのに使う。 */
export const across = (count, half) => Array.from({ length: count }, (_, i) => -half + (2 * half * i) / (count - 1));

/** ミッションで向かう場所すべて。物を置くと行けなくなる。 */
export const missionSpots = (missions) => missions.flatMap(({ start, stages }) => [start, ...stages.flatMap((s) => s.targets)]);

/** 住人の持ち場と、そこに置く物の場所。植物が重ならないように空ける。 */
export const residentSpots = (residents) => residents.flatMap(({ x, z, thing }) => [{ x, z, r: 0.6 }, ...(thing ? [thing] : [])]);

/** 通路の両側に並べる茂み。side は草原から見たエリアの方角。hedge とつながり、外へ抜けられない。 */
export const passageHedge = (side, half = HALF_SIZE) => Array.from({ length: 11 }, (_, i) => [-1, 1].map((edge) => ({
  kind: "bush", fence: true, ...outward(side, -(half - 1.5 + i * 2.3), edge * PASSAGE_HALF),
  r: 1.55 + 0.2 * Math.sin(i * 2.1 + edge), turn: golden(i * 2 + edge), solid: 1.45,
}))).flat();

/** points の線をふさぐ茂みや木を除く。 */
export const clearOf = (plants, points) => plants.filter((p) => distanceToLine(p, points) > ROAD_WIDTH / 2 + p.r + 0.9);

/** from から to へまっすぐ歩けるか。道を渡るのはよいが、道の上を行き先にはできない。 */
export function isOpenPath(area, from, to, obstacles, center = { x: 0, z: 0 }) {
  if (roadGap(area, to) < 0.5 || Math.max(Math.abs(to.x - center.x), Math.abs(to.z - center.z)) > halfOf(area) - 5) return false;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.25);
  return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) => {
    const p = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    const q = resolvePosition(p, obstacles, [square(halfOf(area), center)]);
    // 足元の物に触れた所からも歩き出せるよう、最初の少しは大目に見る
    return Math.hypot(p.x - q.x, p.z - q.z) < (t * steps <= 2 ? 0.3 : 0.01);
  });
}
