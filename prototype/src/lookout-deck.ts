// 胴のまわりを歩ける高い床の、大きさと立ち位置。展望台と木の上の家が同じ決まりを使い、高さと向き face だけを変える。
// 描画に依存しない。
import type { Point } from "./movement.ts";
import { BODY_RADIUS } from "./movement.ts";

/** 胴の半径。地上では当たり判定、上では真ん中の小屋になる。 */
export const BASE_RADIUS = 1.5;
export const DECK_RADIUS = 3.9;
/** 上で歩ける輪の、内側と外側。手すりより内側で止めるので、落ちない。 */
export const WALK_INNER = BASE_RADIUS + BODY_RADIUS;
export const WALK_OUTER = 3.5;

/** 中心 center から、angle の向きへ r 離れた所。 */
export const around = (center: Point, angle: number, r: number): Point =>
  ({ x: center.x + Math.sin(angle) * r, z: center.z + Math.cos(angle) * r });

export const doorOf = (center: Point, face: number, shift = 0) => around(center, face, BASE_RADIUS + 0.6 + shift);
export const scopeOf = (center: Point, face: number) => around(center, face, WALK_OUTER);

/** 昇った直後の立ち位置。先頭が操作中の子で、望遠鏡のすぐ隣にはしない（降りるボタンを先に出す）。 */
export const deckSpots = (center: Point, count: number, face: number) =>
  Array.from({ length: count }, (_, i) => around(center, face + 1.2 + i * 0.45, 2.6));

/** 降りた直後の立ち位置。先頭が操作中の子。 */
export const doorSpots = (center: Point, face: number, shift = 0) => ([[0, 2.2], [-0.5, 2.6], [0.5, 2.6], [0, 3.3]] as const)
  .map(([turn, r]) => around(center, face + turn, r + shift));

/** p が歩ける輪からはみ出していたら、輪の上へ戻した位置。中心に重なったときは face の側へ戻す。 */
export function keepOnDeck(center: Point, p: Point, face: number): Point {
  const [dx, dz] = [p.x - center.x, p.z - center.z];
  const r = Math.hypot(dx, dz);
  const kept = Math.min(WALK_OUTER, Math.max(WALK_INNER, r));
  if (kept === r) return { x: p.x, z: p.z };
  return around(center, r ? Math.atan2(dx, dz) : face, kept);
}
