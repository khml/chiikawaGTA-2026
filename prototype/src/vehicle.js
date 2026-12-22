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
  return { x: car.x + f.x * speed * dt, z: car.z + f.z * speed * dt, heading, speed, steer };
}

/** 障害物から押し戻す。斜めに当たったら壁に沿って滑り、正面なら止まる。 */
export function collideCar(car, obstacles, halfSize) {
  let { x, z, heading, speed } = car;
  for (let i = 0; i < 3; i++) {
    const [front, back] = carCircles({ x, z, heading }).map((c) => {
      const p = resolvePosition(c, obstacles, halfSize, CAR_RADIUS);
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
  return { ...car, x, z, heading, speed };
}
