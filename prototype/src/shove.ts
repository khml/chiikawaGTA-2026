// 描画に依存しない、車どうしの押し合い。町の車も停めてある車も同じ決まりで滑る。
// 押された車の状態には push = { vx, vz, spin, still } が付き、町の車はこれがある間、道の線を走らない。
import type { CarDamage } from "./damage.ts";
import type { Bounds, Circle, Obstacle, Point } from "./movement.ts";
import {
  HEAD_ON_SPEED_LOSS_RATIO, PUSHED_CAR_FRICTION, SLIDE_DISTANCE_PER_IMPACT_SPEED, SLIDE_DISTANCE_REDUCTION,
} from "./tuning.ts";
import type { Segment } from "./traffic.ts";
import type { Contact, Pose } from "./vehicle.ts";
import { carCircles, CAR_RADIUS, forwardOf, leftOf, ownedCircles, settleCar } from "./vehicle.ts";

/** 押された車が線へ戻る先。via は、いったん下がるだけの中継点。 */
export interface PushGoal extends Pose { via?: boolean; forced?: boolean; lane?: Segment; travelled?: number }
export interface Push {
  vx: number; vz: number; spin: number;
  /** 止まってからの秒数。 */
  still?: number;
  /** 最後に押されてからの秒数。 */
  apart?: number;
  struck?: boolean;
  /** よける側。0は、まだ選んでいないか、よけられない。 */
  side?: number;
  hurt?: boolean;
  goal?: PushGoal | null;
  /** 線へ戻る間の、進む速度。 */
  motion?: Point;
  retry?: number;
  released?: boolean;
  checked?: Pose & { aside: boolean };
}
export interface PushedCar extends Pose { speed?: number; push?: Push; damage?: CarDamage; jolted?: boolean }
/** 押される車の持ち主。停めてある車だけが state を持つ。 */
export type CarOwner = Partial<PushedCar> & { state?: PushedCar };
interface Town {
  walls: Obstacle[]; bounds: Bounds; others?: Obstacle[];
  roadGap?: (p: Point) => number;
  chase?: boolean;
  /** ぶつけた側の車の重さ（car-types.ts の倍率）。 */
  weight?: number;
}

/** 相手へ向かう速さがこれに満たない触れ方は、滑らせずに、触れている分だけ動かす。 */
export const MIN_IMPACT = 1.5;
/** これより遅くなった車は、止まったとみなす。 */
export const REST_SPEED = 0.05;
const SPIN = 0.5;
const SPIN_DECAY = 4;
// 押された車が次の車を押す強さ
const PASS_ON = 0.5;
// これだけ離れていたら、次に当たったときは新しい衝突にする
const APART_SECONDS = 0.5;
// 中心のずれがこれより小さいと、ずれた側ではなく道の外へよける
const CENTERED = 0.2;
// 横へよけるときに1コマで動かす上限。一度に動かすと跳んで見える
const DEFLECT_STEP = 0.15;
// これより強くぶつけると、近くの住人が驚く
const JOLT = 6;

/** 秒速 impact で当たった相手が滑る距離。チケットの目安（8m/s で約2.5m、4m/s で約1m）を直線で結ぶ。 */
const slideDistance = (impact: number) => Math.max(0, SLIDE_DISTANCE_PER_IMPACT_SPEED * impact - SLIDE_DISTANCE_REDUCTION);

/** 停めてある車は持ち主の state が位置を持ち、町の車は持ち主そのものが位置を持つ。 */
export const poseOf = (owner: CarOwner) => owner.state ?? (owner as PushedCar);

export const slidingSpeed = (pose: { push?: Push }) => (pose.push ? Math.hypot(pose.push.vx, pose.push.vz) : 0);

/** 壁へ向かう速さを残すと、壁に張り付いたまま回り続ける。 */
function settle(pose: PushedCar, walls: Obstacle[], bounds: Bounds) {
  settleCar(pose, walls, bounds, (pushed) => {
    const size = Math.hypot(pushed.x, pushed.z);
    const into = (pose.push.vx * pushed.x + pose.push.vz * pushed.z) / size;
    if (into >= 0) return;
    pose.push.vx -= (into * pushed.x) / size;
    pose.push.vz -= (into * pushed.z) / size;
  });
}

const circleGap = (mine: Circle[], theirs: Circle[]) => Math.min(...mine.flatMap((m) =>
  theirs.map((t) => Math.hypot(t.x - m.x, t.z - m.z) - m.r - t.r)));

/** pose を横へ distance ずらす。壁に押し戻されるなら null。 */
function shifted(pose: Pose, way: Point, distance: number, walls: Obstacle[], bounds: Bounds) {
  const trial = { x: pose.x + way.x * distance, z: pose.z + way.z * distance, heading: pose.heading };
  let blocked = false;
  settleCar(trial, walls, bounds, (pushed) => (blocked ||= Math.hypot(pushed.x, pushed.z) > 0.02));
  return blocked ? null : trial;
}

/**
 * ぶつけた相手に追いついた車が通り抜けられるように、相手を横へよける。
 * 前へ運ぶと、相手が目安の距離よりずっと遠くまで行く。
 * よける場所がなければ null、よけ切るまでに数コマかかる間は "passing"。
 */
function deflect(pose: PushedCar, mover: Pose & { speed: number }, walls: Obstacle[], bounds: Bounds, roadGap: Town["roadGap"]) {
  const way = Math.sign(mover.speed) || 1;
  const u = { x: forwardOf(mover.heading).x * way, z: forwardOf(mover.heading).z * way };
  const l = leftOf(mover.heading);
  const reach = 2 * CAR_RADIUS;
  const offset = (pose.x - mover.x) * l.x + (pose.z - mover.z) * l.z;
  const lateral = (side: number) => ({ x: l.x * side, z: l.z * side });
  // 通り抜けられる幅が空いている側を、最初に一度だけ選ぶ。途中で変えると左右に跳ねる
  if (!pose.push.side) {
    const gapOn = (side: number) => roadGap({ x: pose.x + l.x * side * reach, z: pose.z + l.z * side * reach });
    const first = Math.abs(offset) > CENTERED ? Math.sign(offset) : (gapOn(-1) > gapOn(1) ? -1 : 1);
    pose.push.side = [first, -first].find((side) =>
      shifted(pose, lateral(side), Math.max(0, reach - side * offset), walls, bounds)) ?? 0;
    if (!pose.push.side) return null;
  }
  const { side } = pose.push;
  let need = 0;
  for (const mine of carCircles(mover)) {
    for (const theirs of carCircles(pose)) {
      const [dx, dz] = [theirs.x - mine.x, theirs.z - mine.z];
      const along = dx * u.x + dz * u.z;
      if (Math.abs(along) >= reach) continue;
      need = Math.max(need, Math.sqrt(reach ** 2 - along ** 2) - side * (dx * l.x + dz * l.z) + 0.002);
    }
  }
  const moved = shifted(pose, lateral(side), need, walls, bounds);
  if (!moved || circleGap(carCircles(mover), carCircles(moved)) < -0.02) return null;
  if (need <= DEFLECT_STEP) {
    Object.assign(pose, moved);
    return "clear";
  }
  pose.x += l.x * side * DEFLECT_STEP;
  pose.z += l.z * side * DEFLECT_STEP;
  // よけ切った先が空いていても、途中で壁の角をかすめることがある
  settle(pose, walls, bounds);
  return "passing";
}

/**
 * contact（collideCar の当たった相手）の車を押す。mover はぶつけた側の車。
 * town の walls は動かない物、others はほかの車の円、roadGap は道の中心線までの距離。
 * chase はプレイヤーの車が押すときで、滑る相手に追いつくと横へよける。
 *
 * 返す impact は相手との相対の速さ。circles は押したあとの相手の円、keep はぶつけた側に残る速さの割合。
 * 相手が動けないときは circles を返さず、ぶつけた側には壁になる。
 */
export function shove(
  { target, direction: n, speed, depth, point }: Omit<Contact, "impact">, mover: Partial<Pose> & { speed: number }, town: Town,
): { impact: number; keep?: number; circles?: Circle[] } {
  const { walls, bounds, others = [], roadGap = () => 0, chase = true, weight = 1 } = town;
  const pose = poseOf(target.owner);
  const sliding = slidingSpeed(pose) > REST_SPEED;
  const f = forwardOf(pose.heading);
  const toward = sliding
    ? pose.push.vx * n.x + pose.push.vz * n.z
    : pose.speed * (f.x * n.x + f.z * n.z);
  const impact = Math.max(0, speed - toward);
  // すべる距離はぶつけた側の勢いで決める。向かってくる相手の速さは足さない
  const strength = speed - Math.max(0, toward);
  const struck = pose.push?.struck;
  const fresh = !pose.push || pose.push.apart > APART_SECONDS;
  pose.push ??= { vx: 0, vz: 0, spin: 0 };
  // 停めてある車（state を持つ）は傷まない。町の車が自分から触れた分は strength に入らないので傷まない
  if (!target.owner.state) {
    if (fresh) pose.push.hurt = false;
    if (!pose.push.hurt) {
      const before = pose.damage?.amount;
      pose.damage?.apply([{ target, impact: strength, broke: false }]);
      pose.push.hurt = pose.damage?.amount > before;
      if (pose.push.hurt && strength >= JOLT) pose.jolted = true;
    }
  }
  Object.assign(pose.push, { still: 0, apart: 0 });
  delete pose.push.goal;
  delete pose.push.motion;
  pose.speed = 0;
  const result = (keep: number) => ({ impact, keep, circles: ownedCircles(carCircles(pose), target.kind, target.owner) });

  if (chase && (sliding || (struck && Math.abs(mover.speed) >= MIN_IMPACT))) {
    const way = deflect(pose, mover as Pose & { speed: number }, [...walls, ...others], bounds, roadGap);
    if (!way) return { impact };
    // よけ切るまで相手を壁にすると、ぶつけた車がそこで止まる
    return way === "clear" ? result(1) : { ...result(1), circles: [] };
  }

  let keep = 1;
  if (!sliding && strength >= MIN_IMPACT) {
    const start = Math.sqrt(2 * PUSHED_CAR_FRICTION * slideDistance(strength) * weight);
    Object.assign(pose.push, { vx: n.x * start, vz: n.z * start, struck: chase, side: 0 });
    pose.push.spin = SPIN * start * (n.x * (point.z - pose.z) - n.z * (point.x - pose.x));
    keep = 1 - (HEAD_ON_SPEED_LOSS_RATIO / weight) * Math.min(1, speed / Math.abs(mover.speed)) ** 2;
  } else if (sliding && impact > 0) {
    pose.push.vx += n.x * impact;
    pose.push.vz += n.z * impact;
  }

  pose.x += n.x * depth;
  pose.z += n.z * depth;
  // ゆっくり押すときに別の車へ重ねないよう、ほかの車も壁として扱う。勢いがあれば、slide が次の車へ伝える
  settle(pose, slidingSpeed(pose) > REST_SPEED ? walls : [...walls, ...others], bounds);
  return result(keep);
}

/** 滑っている車が別の車に重なったら、弱く押して勢いを分ける。 */
function passOn(pose: PushedCar, owners: CarOwner[], walls: Obstacle[], bounds: Bounds) {
  for (const owner of owners) {
    const other = poseOf(owner);
    if (other === pose) continue;
    for (const mine of carCircles(pose)) {
      for (const theirs of carCircles(other)) {
        const distance = Math.hypot(theirs.x - mine.x, theirs.z - mine.z);
        const depth = 2 * CAR_RADIUS - distance;
        if (depth <= 0 || !distance) continue;
        const direction = { x: (theirs.x - mine.x) / distance, z: (theirs.z - mine.z) / distance };
        const speed = Math.max(0, pose.push.vx * direction.x + pose.push.vz * direction.z);
        const [target] = ownedCircles([theirs], "car", owner);
        const others = owners.map(poseOf).filter((p) => p !== pose && p !== other).flatMap(carCircles);
        const { circles } = shove({ target, direction, speed: speed * PASS_ON, depth, point: theirs },
          { speed: speed || 1 }, { walls, bounds, others, chase: false });
        pose.push.vx -= direction.x * speed * PASS_ON;
        pose.push.vz -= direction.z * speed * PASS_ON;
        settle(pose, [...walls, ...circles], bounds);
        return;
      }
    }
  }
}

/** 押された車を dt だけ滑らせる。owners は町の車の状態か、state を持つ停めてある車。 */
export function slide(owners: CarOwner[], dt: number, walls: Obstacle[], bounds: Bounds) {
  for (const owner of owners) {
    const pose = poseOf(owner);
    if (!pose.push) continue;
    pose.push.apart = (pose.push.apart ?? 0) + dt;
    const speed = slidingSpeed(pose);
    if (speed <= REST_SPEED) {
      Object.assign(pose.push, { vx: 0, vz: 0, spin: 0 });
      if (pose.push.apart <= APART_SECONDS) continue;
      Object.assign(pose.push, { struck: false, side: 0 });
      // 停めてある車には戻る先がないので、押された扱いを残さない
      if (owner.state) delete pose.push;
      continue;
    }
    pose.x += pose.push.vx * dt;
    pose.z += pose.push.vz * dt;
    pose.heading += pose.push.spin * dt;
    const rest = Math.max(0, speed - PUSHED_CAR_FRICTION * dt) / speed;
    pose.push.vx *= rest;
    pose.push.vz *= rest;
    pose.push.spin *= Math.exp(-SPIN_DECAY * dt);
    passOn(pose, owners, walls, bounds);
    settle(pose, walls, bounds);
  }
}
