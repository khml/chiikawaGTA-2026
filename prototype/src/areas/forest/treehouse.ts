// 木の上の家の寸法と立ち位置。床の大きさと落ちない輪は展望台と同じ決まり（lookout-deck.ts）で、高さと向きだけが違う。
// 描画に依存しない。
import type { Point } from "../../movement.ts";
import { around, BASE_RADIUS, doorOf, doorSpots } from "../../lookout-deck.ts";

export const TREE_DECK_HEIGHT = 6;
/** 幹の半径。展望台の胴と同じにすると、上で歩ける輪（keepOnDeck）がそのまま使える。 */
export const TRUNK_RADIUS = BASE_RADIUS;
// はしごは、手すりの望遠鏡と重ならないよう、正面から横へずらす
const LADDER_TURN = -0.7;
// はしごの足は、床の縁（3.9m）より外に置く
const LADDER_SHIFT = 2.5;

export const ladderAngle = (face: number) => face + LADDER_TURN;
export const ladderFoot = (center: Point, face: number) => doorOf(center, ladderAngle(face), LADDER_SHIFT);
/** 降りた直後の立ち位置。先頭が操作中の子。 */
export const groundSpots = (center: Point, face: number) => doorSpots(center, ladderAngle(face), LADDER_SHIFT);

/** 縁側に並んで座る所。幹を背にして、外を向く。 */
export const benchSpots = (center: Point, face: number, count: number) =>
  Array.from({ length: count }, (_, i) => around(center, face + Math.PI + (i - (count - 1) / 2) * 0.5, 2.1));
