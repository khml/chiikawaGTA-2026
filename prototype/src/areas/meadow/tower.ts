// 展望台の寸法と、昇り降り、滑空の決まり。描画に依存しない。
import * as deck from "../../lookout-deck.ts";
import { around, BASE_RADIUS, DECK_RADIUS, WALK_INNER, WALK_OUTER } from "../../lookout-deck.ts";
import type { Point } from "../../movement.ts";

export const DECK_HEIGHT = 9;
/** 扉と望遠鏡を向ける方角。町の真ん中を向く。 */
export const FACE = Math.PI / 4;
export { around, BASE_RADIUS, DECK_RADIUS, WALK_INNER, WALK_OUTER };

export const doorOf = (center: Point) => deck.doorOf(center, FACE);
export const scopeOf = (center: Point) => deck.scopeOf(center, FACE);
export const deckSpots = (center: Point, count: number) => deck.deckSpots(center, count, FACE);
export const doorSpots = (center: Point) => deck.doorSpots(center, FACE);
export const keepOnDeck = (center: Point, p: Point) => deck.keepOnDeck(center, p, FACE);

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
