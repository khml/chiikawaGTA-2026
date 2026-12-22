// 車から降りる場所の選び方。壁際や桟橋の上でも、全員が物に埋まらず、壁の向こうへも出ないようにする。
import { BODY_RADIUS, resolvePosition } from "./movement.js";

// 車のすぐ脇がふさがっているときに、順に広げて探す
const RINGS = [2.1, 2.7, 3.3, 4, 5, 6];
const DIRECTIONS = 16;
const SAMPLE = 0.15;
// 降りる人が届かない遠くの物は調べない
const NEARBY = RINGS.at(-1) + 3;

const distanceTo = (o, { x, z }) => "r" in o
  ? Math.hypot(o.x - x, o.z - z) - o.r
  : Math.hypot(Math.max(o.minX - x, 0, x - o.maxX), Math.max(o.minZ - z, 0, z - o.maxZ));

const unmoved = (spot, obstacles, bounds, radius) => {
  const p = resolvePosition(spot, obstacles, bounds, radius);
  return Math.hypot(p.x - spot.x, p.z - spot.z) < 0.01;
};

/** 車から spot まで、壁を越えずに行けるか。越えると海の中や家の裏に降りる。 */
function reachable(from, spot, walls, bounds) {
  const steps = Math.ceil(Math.hypot(spot.x - from.x, spot.z - from.z) / SAMPLE);
  return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) =>
    unmoved({ x: from.x + (spot.x - from.x) * t, z: from.z + (spot.z - from.z) * t }, walls, bounds, BODY_RADIUS / 2));
}

function* candidates(car) {
  yield* car.exits();
  const { x, z, heading } = car.state;
  for (const distance of RINGS) {
    for (let k = 0; k < DIRECTIONS; k++) {
      // 横を先に試し、前後へ回る
      const angle = heading + Math.PI / 2 + (k * Math.PI * 2) / DIRECTIONS;
      yield { x: x + Math.sin(angle) * distance, z: z + Math.cos(angle) * distance };
    }
  }
}

/**
 * count 人の降りる場所。walls は動かない物、others は車や人の円、space は1人が占める半径。
 */
export function exitSpots(car, count, { walls, others, bounds, space }) {
  const near = walls.filter((o) => distanceTo(o, car.state) < NEARBY);
  const taken = [];
  return Array.from({ length: count }, () => {
    const around = [...near, ...others, ...taken];
    let spot;
    for (const candidate of candidates(car)) {
      if (!unmoved(candidate, around, bounds) || !reachable(car.state, candidate, near, bounds)) continue;
      spot = candidate;
      break;
    }
    spot ??= resolvePosition(car.exits()[0], around, bounds);
    taken.push({ x: spot.x, z: spot.z, r: space });
    return spot;
  });
}
