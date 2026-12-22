// 描画に依存しない車の動き。向き0は+Z方向で、増えると左へ曲がる。
import { resolvePosition } from "./movement.js";

export const MAX_SPEED = 8;
export const TURBO_SPEED = 11;
export const MAX_REVERSE = 2.5;
const ACCELERATION = 5;
const BRAKE = 11;
const HANDBRAKE = 16;
const DRAG = 1.6;
const WHEEL_BASE = 1.6;
const MAX_STEER = 0.62;

// 車体を前後2つの円で近似する。1つの円だと、横幅が長さと同じだけ必要になり道を通れない
export const CAR_RADIUS = 0.85;
const CIRCLE_OFFSET = 0.55;
// 押し戻した直後は相手とのすき間が0になるので、少し離れるまでは同じ衝突とみなす
const CONTACT_MARGIN = 0.15;

const approach = (value, target, amount) =>
  value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

export const forwardOf = (heading) => ({ x: Math.sin(heading), z: Math.cos(heading) });
export const leftOf = (heading) => ({ x: Math.cos(heading), z: -Math.sin(heading) });

/** 車が占める場所を、ほかの物から見た障害物として返す。 */
export function carCircles({ x, z, heading }) {
  const f = forwardOf(heading);
  return [1, -1].map((side) => ({
    x: x + f.x * CIRCLE_OFFSET * side,
    z: z + f.z * CIRCLE_OFFSET * side,
    r: CAR_RADIUS,
  }));
}

function nextSpeed(speed, { forward, back, brake }, dt, topSpeed) {
  if (brake) return approach(speed, 0, HANDBRAKE * dt);
  const throttle = (forward ? 1 : 0) - (back ? 1 : 0);
  if (!throttle) return approach(speed, 0, DRAG * dt);
  if (speed * throttle < 0) return approach(speed, 0, BRAKE * dt);
  return approach(speed, throttle > 0 ? topSpeed : -MAX_REVERSE, ACCELERATION * dt);
}

export function driveCar(car, input, dt, topSpeed = MAX_SPEED) {
  const speed = nextSpeed(car.speed, input, dt, topSpeed);
  const turn = input.steer ?? (input.left ? 1 : 0) - (input.right ? 1 : 0);
  // 速いほど切れ角を抑えないと、最高速で曲がったときにその場で回ってしまう
  const limit = MAX_STEER / (1 + Math.abs(speed) * 0.16);
  const steer = approach(car.steer, turn * limit, 2.6 * dt);
  const heading = car.heading + (speed * Math.tan(steer) / WHEEL_BASE) * dt;
  const f = forwardOf(heading);
  // 触れている相手の記録を落とすと、次のコマで同じ衝突をもう一度数える
  return { ...car, x: car.x + f.x * speed * dt, z: car.z + f.z * speed * dt, heading, speed, steer };
}

/**
 * 車の円に、何の車かを付ける。owner は車そのもので、ぶつかった相手を見分けるのに使う。
 * 列挙されると、ブラウザの確認が円を値で受け取るときに、見た目の部品まで辿って失敗する。
 */
export const ownedCircles = (circles, kind, owner) =>
  circles.map((c) => Object.defineProperty({ ...c, kind }, "owner", { value: owner }));

/** 当たった相手を見分ける値。いくつかの円でできた相手も、1つに数える。 */
export const keyOf = (obstacle) => obstacle.owner ?? obstacle.id ?? obstacle;

/** 車の円から相手の表面までのすき間（重なると負）と、相手へ向かう向き。 */
function reachTo(c, o) {
  const inBox = !("r" in o) && c.x > o.minX && c.x < o.maxX && c.z > o.minZ && c.z < o.maxZ;
  const near = "r" in o ? o : inBox ? { x: (o.minX + o.maxX) / 2, z: (o.minZ + o.maxZ) / 2 }
    : { x: Math.max(o.minX, Math.min(c.x, o.maxX)), z: Math.max(o.minZ, Math.min(c.z, o.maxZ)) };
  const distance = Math.hypot(near.x - c.x, near.z - c.z) || 1e-9;
  return {
    gap: (inBox ? 0 : distance - (o.r ?? 0)) - CAR_RADIUS,
    direction: { x: (near.x - c.x) / distance, z: (near.z - c.z) / distance },
  };
}

/** 車が触れている相手ごとに、一番強く向かっている所を調べる。 */
function contactsOf(car, obstacles) {
  const f = forwardOf(car.heading);
  const found = new Map();
  for (const c of carCircles(car)) {
    for (const o of obstacles) {
      const { gap, direction } = reachTo(c, o);
      if (gap >= CONTACT_MARGIN) continue;
      const key = keyOf(o);
      const speed = Math.max(0, car.speed * (f.x * direction.x + f.z * direction.z));
      const last = found.get(key);
      const overlaps = gap < 0 || Boolean(last?.overlaps);
      // 重なっていない部分の速さは数えない。まだ当たっていないため
      if (!last || (gap < 0 && (!last.hit || speed > last.hit.speed))) {
        found.set(key, { overlaps, hit: gap < 0 ? { target: o, speed, direction } : null });
      } else last.overlaps = overlaps;
    }
  }
  return found;
}

/**
 * 障害物から押し戻す。斜めに当たったら壁に沿って滑り、正面なら止まる。
 * fragilityOf(obstacle) が {speed, drag} を返す相手は、その速さ以上で向かうと押し戻さずに壊し、速さを drag の割合だけ失う。
 *
 * hits はこのコマで当たった相手の { target, speed, direction, broke } の並び。speed は相手へ向かう向きの速さ。
 * 触れ続けている相手は、壊れた場合を除いて、二度は入らない。
 */
export function collideCar(car, obstacles, bounds, fragilityOf = () => null) {
  let { x, z, heading, speed } = car;
  const hits = [];
  const touching = new Set();
  const broken = new Set();
  for (const [key, { overlaps, hit }] of contactsOf(car, obstacles)) {
    const fragility = hit && fragilityOf(hit.target);
    const broke = Boolean(fragility) && hit.speed >= fragility.speed;
    if (broke) {
      broken.add(key);
      speed *= 1 - fragility.drag;
    }
    const counted = car.touching?.has(key);
    // 重なったことがない相手は、近くを通っただけなので記録しない
    if (overlaps || counted) touching.add(key);
    if (hit && (broke || (!counted && hit.speed > 0))) hits.push({ ...hit, broke });
  }
  const solid = broken.size ? obstacles.filter((o) => !broken.has(keyOf(o))) : obstacles;
  for (let i = 0; i < 3; i++) {
    const [front, back] = carCircles({ x, z, heading }).map((c) => {
      const p = resolvePosition(c, solid, bounds, CAR_RADIUS);
      return { x: p.x - c.x, z: p.z - c.z };
    });
    const f = forwardOf(heading);
    const l = leftOf(heading);
    const along = (d) => d.x * f.x + d.z * f.z;
    const across = (d) => d.x * l.x + d.z * l.z;
    const push = { x: front.x + back.x, z: front.z + back.z };
    const size = Math.hypot(push.x, push.z);
    if (size < 1e-6) break;

    const lengthwise = along(front) + along(back);
    const sideways = (across(front) + across(back)) / 2;
    x += f.x * lengthwise + l.x * sideways;
    z += f.z * lengthwise + l.z * sideways;
    heading += (across(front) - across(back)) / (2 * CIRCLE_OFFSET);

    const facing = along(push) / size;
    if (speed * facing < 0) speed *= 1 - facing ** 2;
  }
  return { ...car, x, z, heading, speed, hits, touching };
}
