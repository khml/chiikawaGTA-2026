// 展望台の寸法と、昇り降り、滑空の決まり。描画に依存しない。
import type { Point } from "../../movement.ts";
import { BODY_RADIUS } from "../../movement.ts";

export const DECK_HEIGHT = 9;
/** 塔の胴の半径。地上では当たり判定、上では真ん中の小屋になる。 */
export const BASE_RADIUS = 1.5;
export const DECK_RADIUS = 3.9;
/** 上で歩ける輪の、内側と外側。手すりより内側で止めるので、落ちない。 */
export const WALK_INNER = BASE_RADIUS + BODY_RADIUS;
export const WALK_OUTER = 3.5;
/** 扉と望遠鏡を向ける方角。町の真ん中を向く。 */
export const FACE = Math.PI / 4;

/** 塔の中心 center から、angle の向きへ r 離れた所。 */
export const around = (center: Point, angle: number, r: number): Point =>
  ({ x: center.x + Math.sin(angle) * r, z: center.z + Math.cos(angle) * r });

export const doorOf = (center: Point) => around(center, FACE, BASE_RADIUS + 0.6);
export const scopeOf = (center: Point) => around(center, FACE, WALK_OUTER);

/** 昇った直後の立ち位置。先頭が操作中の子で、望遠鏡のすぐ隣にはしない（降りるボタンを先に出す）。 */
export const deckSpots = (center: Point, count: number) =>
  Array.from({ length: count }, (_, i) => around(center, FACE + 1.2 + i * 0.45, 2.6));

/** 降りた直後の立ち位置。先頭が操作中の子。 */
export const doorSpots = (center: Point) => ([[0, 2.2], [-0.5, 2.6], [0.5, 2.6], [0, 3.3]] as const)
  .map(([turn, r]) => around(center, FACE + turn, r));

/** p が歩ける輪からはみ出していたら、輪の上へ戻した位置。 */
export function keepOnDeck(center: Point, p: Point): Point {
  const [dx, dz] = [p.x - center.x, p.z - center.z];
  const r = Math.hypot(dx, dz);
  const kept = Math.min(WALK_OUTER, Math.max(WALK_INNER, r));
  if (kept === r) return { x: p.x, z: p.z };
  return around(center, r ? Math.atan2(dx, dz) : FACE, kept);
}

/** 小川は歩いて渡れる浅さで当たり判定が無いので、滑空で降りる所を選ぶときだけ、円の並びでふさぐ。 */
export const creekCircles = (creek: Point[], r = 1) => creek.slice(1).flatMap((to, i) => {
  const from = creek[i];
  const count = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.5);
  return Array.from({ length: count + 1 }, (_, k) =>
    ({ x: from.x + ((to.x - from.x) * k) / count, z: from.z + ((to.z - from.z) * k) / count, r }));
});

export const GLIDE_SPEED = 2.6;
export const GLIDE_FALL = 0.6;
const HURRY_SPEED = 16;
const HURRY_FALL = 5;
// この高さから、降りる所を決めて向かう。屋根の上を、ねらった所まで届く高さ
const LAND_FROM = 3;
// 降りる所へ着くまで、地面には着けない
const SKIM = 0.4;
// これより塔に近い間は外へ向かい、屋根を突き抜けない
const CLEAR_OF_TOWER = 4.8;

export interface Glide extends Point { height: number; heading: number; spot: Point | null; hurried: boolean; done: boolean }

export const startGlide = ({ x, z }: Point, height: number, heading: number): Glide =>
  ({ x, z, height, heading, spot: null, hurried: false, done: false });

/**
 * 滑空を dt 秒進める。heading は向かいたい向き、limit はエリアの中心からの行ける範囲、
 * landing(p) は p の近くで降りられる所。
 */
export function stepGlide(glide: Glide, dt: number, { heading, center, limit, landing }: {
  heading: number; center: Point; limit: number; landing: (p: Point) => Point;
}) {
  if (glide.done) return glide;
  let height = Math.max(0, glide.height - (glide.hurried ? HURRY_FALL : GLIDE_FALL) * dt);
  if (!glide.spot && (glide.hurried || height < LAND_FROM)) glide.spot = landing({ x: glide.x, z: glide.z });
  if (!glide.spot) {
    const near = Math.hypot(glide.x - center.x, glide.z - center.z) < CLEAR_OF_TOWER;
    glide.heading = near ? Math.atan2(glide.x - center.x, glide.z - center.z) : heading;
    glide.x += Math.sin(glide.heading) * GLIDE_SPEED * dt;
    glide.z += Math.cos(glide.heading) * GLIDE_SPEED * dt;
    // エリアの囲いと同じ、角の丸い四角の内側に留める
    const reach = (glide.x ** 4 + glide.z ** 4) ** 0.25;
    if (reach > limit) {
      glide.x *= limit / reach;
      glide.z *= limit / reach;
    }
  } else {
    const gap = Math.hypot(glide.spot.x - glide.x, glide.spot.z - glide.z);
    const step = (glide.hurried ? HURRY_SPEED : GLIDE_SPEED) * dt;
    if (gap > step) {
      glide.heading = Math.atan2(glide.spot.x - glide.x, glide.spot.z - glide.z);
      glide.x += ((glide.spot.x - glide.x) * step) / gap;
      glide.z += ((glide.spot.z - glide.z) * step) / gap;
      height = Math.max(height, SKIM);
    } else {
      Object.assign(glide, { x: glide.spot.x, z: glide.spot.z });
      if (height === 0) {
        // 向かう間に町の車や住人が来ていたら、よけ直す
        const again = landing(glide.spot);
        if (Math.hypot(again.x - glide.x, again.z - glide.z) > 0.05) glide.spot = again;
        else glide.done = true;
      }
    }
  }
  glide.height = height;
  return glide;
}
