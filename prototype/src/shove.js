// 描画に依存しない、車どうしの押し合い。町の車も停めてある車も同じ決まりで滑る。
// 押された車の状態には push = { vx, vz, spin, still } が付き、町の車はこれがある間、道の線を走らない。
import { carCircles, CAR_RADIUS, forwardOf, ownedCircles, settleCar } from "./vehicle.js";

/** 相手へ向かう速さがこれに満たない触れ方は、滑らせずに、触れている分だけ動かす。 */
export const MIN_IMPACT = 1.5;
/** これより遅くなった車は、止まったとみなす。 */
export const REST_SPEED = 0.05;
const FRICTION = 8;
// 最高速の正面衝突で、ぶつけた車が失う速さの割合
const LOSS = 0.3;
const SPIN = 0.5;
const SPIN_DECAY = 4;
// 押された車が次の車を押す強さ
const PASS_ON = 0.6;

/** 秒速 impact で当たった相手が滑る距離。チケットの目安（8m/s で約2.5m、4m/s で約1m）を直線で結ぶ。 */
const slideDistance = (impact) => Math.max(0, 0.375 * impact - 0.5);

/** 停めてある車は持ち主の state が位置を持ち、町の車は持ち主そのものが位置を持つ。 */
export const poseOf = (owner) => owner.state ?? owner;

export const slidingSpeed = (pose) => (pose.push ? Math.hypot(pose.push.vx, pose.push.vz) : 0);

/** 壁へ向かう速さを残すと、壁に張り付いたまま回り続ける。 */
function settle(pose, walls, bounds) {
  settleCar(pose, walls, bounds, (pushed) => {
    const size = Math.hypot(pushed.x, pushed.z);
    const into = (pose.push.vx * pushed.x + pose.push.vz * pushed.z) / size;
    if (into >= 0) return;
    pose.push.vx -= (into * pushed.x) / size;
    pose.push.vz -= (into * pushed.z) / size;
  });
}

/**
 * contact（collideCar の当たった相手）の車を押す。mover はぶつけた側の速さ。
 * walls は動かない物、others はほかの車の円。
 * 返す circles は押したあとの相手の円、keep はぶつけた側に残る速さの割合。
 */
export function shove({ target, direction: n, speed, depth, point }, mover, walls, bounds, others = []) {
  const pose = poseOf(target.owner);
  const sliding = slidingSpeed(pose) > REST_SPEED;
  const f = forwardOf(pose.heading);
  const away = sliding
    ? pose.push.vx * n.x + pose.push.vz * n.z
    : Math.max(0, pose.speed * (f.x * n.x + f.z * n.z));
  pose.push ??= { vx: 0, vz: 0, spin: 0 };
  pose.push.still = 0;
  delete pose.push.goal;
  pose.speed = 0;

  let keep = 1;
  const impact = speed - away;
  // 滑っている相手に追いついても、もう一度は速さを奪わない。奪うと、続けて押すうちに止まってしまう
  if (!sliding && impact >= MIN_IMPACT) {
    const start = Math.sqrt(2 * FRICTION * slideDistance(impact));
    Object.assign(pose.push, { vx: n.x * start, vz: n.z * start });
    pose.push.spin = SPIN * start * (n.x * (point.z - pose.z) - n.z * (point.x - pose.x));
    keep = 1 - LOSS * Math.min(1, speed / Math.abs(mover)) ** 2;
  } else if (sliding && impact > 0) {
    pose.push.vx += n.x * impact;
    pose.push.vz += n.z * impact;
  }

  pose.x += n.x * depth;
  pose.z += n.z * depth;
  // ゆっくり押すときに別の車へ重ねないよう、ほかの車も壁として扱う。勢いがあれば、slide が次の車へ伝える
  settle(pose, slidingSpeed(pose) > REST_SPEED ? walls : [...walls, ...others], bounds);
  return { circles: ownedCircles(carCircles(pose), target.kind, target.owner), keep };
}

/** 滑っている車が別の車に重なったら、弱く押して勢いを分ける。 */
function passOn(pose, owners, walls, bounds) {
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
        const { circles } = shove(
          { target, direction, speed: speed * PASS_ON, depth, point: theirs }, speed, walls, bounds);
        pose.push.vx -= direction.x * speed * PASS_ON;
        pose.push.vz -= direction.z * speed * PASS_ON;
        settle(pose, [...walls, ...circles], bounds);
        return;
      }
    }
  }
}

/** 押された車を dt だけ滑らせる。owners は町の車の状態か、state を持つ停めてある車。 */
export function slide(owners, dt, walls, bounds) {
  for (const owner of owners) {
    const pose = poseOf(owner);
    const speed = slidingSpeed(pose);
    if (speed <= REST_SPEED) {
      if (pose.push) Object.assign(pose.push, { vx: 0, vz: 0, spin: 0 });
      continue;
    }
    pose.x += pose.push.vx * dt;
    pose.z += pose.push.vz * dt;
    pose.heading += pose.push.spin * dt;
    const rest = Math.max(0, speed - FRICTION * dt) / speed;
    pose.push.vx *= rest;
    pose.push.vz *= rest;
    pose.push.spin *= Math.exp(-SPIN_DECAY * dt);
    passOn(pose, owners, walls, bounds);
    settle(pose, walls, bounds);
  }
}
