// レースの走り。町の vehicle.ts は横滑りを持たず、直すと町の乗り心地も変わるので、分けて持つ。
import type { Course } from "./course.ts";

export const TOP_SPEED = 15;
const ACCEL = 9;
const BRAKE = 20;
const TURN = 1.7;
const DRIFT_MIN_SPEED = 7;
const DRIFT_MIN_STEER = 0.3;
/** ドリフトをこの秒数保つと、段階が上がる。 */
export const DRIFT_LEVELS = [0.7, 1.6];
const BOOST_SECONDS = [0.7, 1.4];
export const BOOST_SPEED = TOP_SPEED * 1.35;
const BOOST_ACCEL = 30;
const ROUGH = 0.55;
const SLOW = 0.45;
/** 道の端からこれより外へは出られない。 */
export const VERGE = 7;
/** 道の端に当たったときの速さの下限。これより落とすと、切ったままの車が端に張り付いて止まる。 */
const WALL_SPEED = 8;
const WALL_BRAKE = 12;
const WALL_TURN = 2.5;
export const JUMP_SPEED = 6.5;
const GRAVITY = 18;

export interface Kart {
  x: number; z: number; heading: number; speed: number;
  /** ドリフトの向き。左が1、右が-1、していなければ0。 */
  drift: number;
  charge: number;
  /** ダッシュ、遅くなる、の残り秒数。 */
  boost: number;
  slow: number;
  /** 地面からの高さと、上への速さ。 */
  y: number;
  vy: number;
}
/** steer は左が正で -1〜1。 */
export interface KartInput { steer: number; drift?: boolean; brake?: boolean; pace?: number }

export const createKart = ({ x, z, heading }: { x: number; z: number; heading: number }): Kart =>
  ({ x, z, heading, speed: 0, drift: 0, charge: 0, boost: 0, slow: 0, y: 0, vy: 0 });

export const driftLevel = (charge: number) => DRIFT_LEVELS.filter((seconds) => charge >= seconds).length;

export function stepKart(kart: Kart, input: KartInput, course: Course, dt: number): Kart {
  const next = { ...kart };
  const steer = Math.max(-1, Math.min(1, input.steer));
  if (!next.drift && !next.y && input.drift && Math.abs(steer) >= DRIFT_MIN_STEER && next.speed >= DRIFT_MIN_SPEED) {
    next.drift = Math.sign(steer);
    next.charge = 0;
  } else if (next.drift && (!input.drift || next.speed < DRIFT_MIN_SPEED)) {
    const level = input.drift ? 0 : driftLevel(next.charge);
    if (level) next.boost = BOOST_SECONDS[level - 1];
    next.drift = 0;
    next.charge = 0;
  }
  if (next.drift) next.charge += dt;

  const { s, side } = course.locate(next.x, next.z);
  const rough = Math.abs(side) > course.half && !next.boost && !next.y;
  const top = (next.boost ? BOOST_SPEED : TOP_SPEED * (input.pace ?? 1)) * (rough ? ROUGH : 1) * (next.slow ? SLOW : 1);
  const target = input.brake ? 0 : top;
  const rate = next.speed > target ? (input.brake ? BRAKE : ACCEL) : next.boost ? BOOST_ACCEL : ACCEL;
  next.speed += Math.sign(target - next.speed) * Math.min(Math.abs(target - next.speed), rate * dt);

  // ドリフト中は、外へ切っても曲がる向きは変わらず、曲がり方だけがゆるくなる
  const turn = next.drift ? next.drift * (1.1 + 0.6 * steer * next.drift) : steer * TURN;
  next.heading += turn * Math.min(1, next.speed / 6) * dt;
  next.x += Math.sin(next.heading) * next.speed * dt;
  next.z += Math.cos(next.heading) * next.speed * dt;

  const now = course.locate(next.x, next.z);
  const limit = course.half + VERGE;
  if (Math.abs(now.side) > limit) {
    const edge = course.at(now.s, Math.sign(now.side) * limit);
    next.x = edge.x;
    next.z = edge.z;
    next.speed = Math.min(next.speed, Math.max(WALL_SPEED, next.speed - WALL_BRAKE * dt));
    // 車の向きを道に沿わせて、端を滑らせる。逆走中は、逆の向きへ沿わせる
    const off = Math.atan2(Math.sin(edge.heading - next.heading), Math.cos(edge.heading - next.heading));
    const along = Math.abs(off) > Math.PI / 2 ? off - Math.sign(off) * Math.PI : off;
    next.heading += Math.max(-WALL_TURN * dt, Math.min(WALL_TURN * dt, along));
  }
  if (!next.y && course.jumps?.some((jump) => s < jump && now.s >= jump && now.s - s < 5)) {
    next.vy = JUMP_SPEED * Math.min(1, next.speed / TOP_SPEED);
  }
  if (next.y || next.vy) {
    next.vy -= GRAVITY * dt;
    next.y = Math.max(0, next.y + next.vy * dt);
    if (!next.y) next.vy = 0;
  }
  next.boost = Math.max(0, next.boost - dt);
  next.slow = Math.max(0, next.slow - dt);
  return next;
}
