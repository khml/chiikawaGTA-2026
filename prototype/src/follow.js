// 集合中の仲間が、操作中のキャラについて行く動き。
import { alleySlots } from "./areas/meadow/nooks.ts";
import { RUN_SPEED, WALK_SPEED } from "./character.js";
import { resolvePosition } from "./movement.ts";
import { FOLLOW_SLOTS } from "./party.ts";

const FOLLOW_START = 0.6;
const FOLLOW_STOP = 0.12;
const FOLLOW_RUN = 1.4;
// これより遠くへはぐれたら、そばへ呼び戻す
export const FOLLOW_LOST = 9;

/** 仲間が向かう場所。 */
export function followSlots(leader, obstacles, bounds) {
  const heading = leader.object.rotation.y;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  const spots = alleySlots(leader.position, heading, FOLLOW_SLOTS.length) ?? FOLLOW_SLOTS.map(([side, back]) => ({
    x: leader.position.x + side * cos - back * sin,
    z: leader.position.z - side * sin - back * cos,
  }));
  // 家の中を目標にすると壁に向かって歩き続けるので、立てる場所へずらす
  return spots.map((spot) => resolvePosition(spot, obstacles, bounds));
}

/** pace は、前を行くキャラの速さ。走り続けて速くなったときに、置いていかれないようにする。 */
export function followDirection(follower, slot, pace = 0) {
  const dx = slot.x - follower.position.x;
  const dz = slot.z - follower.position.z;
  const distance = Math.hypot(dx, dz);
  // 経路探索はしないので、家の裏で引っかかってはぐれたら呼び戻す
  if (distance > FOLLOW_LOST) {
    follower.position.x = slot.x;
    follower.position.z = slot.z;
    return { direction: { x: 0, z: 0 }, speed: 0 };
  }
  // 開始と停止の距離を分けないと、境目で小刻みに動き続ける
  follower.following = distance > (follower.following ? FOLLOW_STOP : FOLLOW_START);
  return {
    direction: follower.following ? { x: dx / distance, z: dz / distance } : { x: 0, z: 0 },
    speed: distance > FOLLOW_RUN ? Math.max(RUN_SPEED, pace) * 1.1 : WALK_SPEED * 1.1,
  };
}
