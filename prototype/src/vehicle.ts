// 描画に依存しない車の動き。向き0は+Z方向で、増えると左へ曲がる。
import type { Bounds, Circle, MoveInput, Obstacle, Point } from "./movement.ts";
import { resolvePosition, turnToward } from "./movement.ts";
import {
  CAR_CLIMB, gradeAlong, groundAt, isHilly, SLOPE_PULL, SLOPE_SPEED, SLOPE_SPEED_MAX, SLOPE_SPEED_MIN, slopeAt, tooSteep,
} from "./terrain.ts";
import type { Push } from "./shove.ts";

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

export interface Pose extends Point { heading: number }
/** pace は、アクセルで出す速さの、最高速に対する割合。省くと最高速まで出す。 */
export interface DriveInput extends MoveInput { brake?: boolean; steer?: number; pace?: number }
/** 車の種類ごとの、走り方の倍率。 */
export interface Traits { accel?: number; turn?: number; grip?: number }
/** 車が当たった相手1つ分。 */
export interface Contact {
  target: Obstacle;
  /** 相手へ向かう速さ。 */
  speed: number;
  /** 相手も動くときの、相対の速さ。 */
  impact: number;
  direction: Point;
  /** 相手の表面の、当たった位置。 */
  point: Point;
  depth: number;
}
export interface Hit extends Contact { broke: boolean }
export interface CarState extends Pose {
  speed: number;
  steer?: number;
  push?: Push;
  /** 触れ続けている相手。離れるまで、同じ衝突を数え直さない。 */
  touching?: Set<unknown>;
}

const approach = (value: number, target: number, amount: number) =>
  value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

export const forwardOf = (heading: number): Point => ({ x: Math.sin(heading), z: Math.cos(heading) });
export const leftOf = (heading: number): Point => ({ x: Math.cos(heading), z: -Math.sin(heading) });

/** 車が占める場所を、ほかの物から見た障害物として返す。 */
export function carCircles({ x, z, heading }: Pose): Circle[] {
  const f = forwardOf(heading);
  return [1, -1].map((side) => ({
    x: x + f.x * CIRCLE_OFFSET * side,
    z: z + f.z * CIRCLE_OFFSET * side,
    r: CAR_RADIUS,
  }));
}

function nextSpeed(speed: number, { forward, back, brake, pace = 1 }: DriveInput, dt: number, topSpeed: number,
  { accel = 1, grip = 1 }: Traits, road: number) {
  if (brake) return approach(speed, 0, HANDBRAKE * grip * road * dt);
  const throttle = (forward ? 1 : 0) - (back ? 1 : 0);
  if (!throttle) return approach(speed, 0, DRAG * road * dt);
  if (speed * throttle < 0) return approach(speed, 0, BRAKE * grip * road * dt);
  return approach(speed, throttle > 0 ? topSpeed * pace : -MAX_REVERSE, ACCELERATION * accel * dt);
}

/**
 * traits は車の種類の倍率（car-types.ts）。省くと、いつもの車の動き。
 * road は路面での減速の効き。1より小さいと、雨や雪の日のように止まりにくくなる。
 */
export function driveCar<T extends CarState>(car: T, input: DriveInput, dt: number, topSpeed = MAX_SPEED, traits: Traits = {}, road = 1): T {
  const { turn: handling = 1, grip = 1 } = traits;
  // 前後の車輪の幅で傾きを測る。狭くすると、でこぼこで速さが揺れる
  const grade = isHilly() ? gradeAlong(car.x, car.z, Math.sin(car.heading), Math.cos(car.heading), WHEEL_BASE / 2) : 0;
  const top = grade ? topSpeed * Math.max(SLOPE_SPEED_MIN, Math.min(SLOPE_SPEED_MAX, 1 - SLOPE_SPEED * grade)) : topSpeed;
  let speed = nextSpeed(car.speed, input, dt, top, traits, road);
  if (grade && !input.brake) speed = pulledBy(grade, speed, topSpeed, dt);
  const turn = input.steer ?? (input.left ? 1 : 0) - (input.right ? 1 : 0);
  // 速いほど切れ角を抑えないと、最高速で曲がったときにその場で回ってしまう
  const limit = MAX_STEER / (1 + Math.abs(speed) * 0.16);
  const steer = approach(car.steer, turn * limit, 2.6 * grip * dt);
  const heading = car.heading + (speed * Math.tan(steer) / WHEEL_BASE) * handling * dt;
  const f = forwardOf(heading);
  // 触れている相手の記録を落とすと、次のコマで同じ衝突をもう一度数える
  const next = { ...car, x: car.x + f.x * speed * dt, z: car.z + f.z * speed * dt, heading, speed, steer };
  return isHilly() && speed ? stopAtCliff(car, next) : next;
}

// 止まっている車は引かない。手を離すと坂の下へ転がり出すと、狙った所に止められない
function pulledBy(grade: number, speed: number, topSpeed: number, dt: number) {
  const pulled = speed - SLOPE_PULL * grade * dt;
  if (speed === 0 || pulled * speed < 0) return 0;
  return Math.max(-MAX_REVERSE, Math.min(topSpeed * SLOPE_SPEED_MAX, pulled));
}

// 崖にぶつかるのを調べる、進む側の車体の角。車の中心から前後と左右
const NOSE = 1.2;
// 崖をこすった1刻みで、崖に沿う向きへ回る割合
const SCRAPE_TURN = 0.05;
const SIDE = 0.6;
// 中心よりこれだけ高い所に角があれば、走ってぶつかったのではなく、重なって置かれた
const BURIED_HEIGHT = 0.4;
// 重なった車を、1刻みに崖から離す長さ
const PUSH_OUT = 0.03;

/** 進む側の角のうち、上れない坂へ入る方の位置。なければ null。 */
function cliffAhead(from: Pose, to: Pose, lead: number): Point | null {
  for (const side of [SIDE, -SIDE]) {
    const [a, b] = [from, to].map(({ x, z, heading }) => ({
      x: x + Math.sin(heading) * lead + Math.cos(heading) * side, z: z + Math.cos(heading) * lead - Math.sin(heading) * side,
    }));
    if (tooSteep(a.x, a.z, b.x, b.z, CAR_CLIMB)) return b;
  }
  return null;
}

/** 車の角が、車の中心より高い、上れない坂に重なっていれば、そこから離れる向き。なければ null。 */
function wayOut({ x, z, heading }: Pose): Point | null {
  for (const end of [1, -1]) {
    for (const side of [SIDE, -SIDE]) {
      const cx = x + Math.sin(heading) * NOSE * end + Math.cos(heading) * side;
      const cz = z + Math.cos(heading) * NOSE * end - Math.sin(heading) * side;
      if (groundAt(cx, cz) <= groundAt(x, z) + BURIED_HEIGHT) continue;
      const g = slopeAt(cx, cz);
      const steepness = Math.hypot(g.x, g.z);
      if (steepness > CAR_CLIMB) return { x: -g.x / steepness, z: -g.z / steepness };
    }
  }
  return null;
}

/** 崖へ向かう車は、斜めなら崖に沿って滑り、正面なら止まる。下がれば離れられる。 */
function stopAtCliff<T extends CarState>(car: T, next: T): T {
  const lead = Math.sign(next.speed) * NOSE;
  const cliff = cliffAhead(car, next, lead);
  if (!cliff) return next;
  // 起こした車や押された車は、車体が崖に重なることがある。前にも後ろにも上りになる隅では、ペダルを踏めば押し出す
  const out = wayOut(car);
  if (out) return { ...next, x: car.x + out.x * PUSH_OUT, z: car.z + out.z * PUSH_OUT, heading: car.heading };
  const [dx, dz] = [next.x - car.x, next.z - car.z];
  const g = slopeAt(cliff.x, cliff.z);
  const uphill = Math.max(0, dx * g.x + dz * g.z) / (g.x * g.x + g.z * g.z || 1);
  const slid = { ...next, x: car.x + dx - g.x * uphill, z: car.z + dz - g.z * uphill, heading: car.heading };
  const share = Math.hypot(slid.x - car.x, slid.z - car.z) / (Math.hypot(dx, dz) || 1);
  if (share < 0.05 || cliffAhead(car, slid, lead)) return { ...next, x: car.x, z: car.z, heading: car.heading, speed: 0 };
  // 壁と同じく、当たった車は崖に沿う向きへ少し回る。回らないと、崖の隅で切り返せない
  const along = Math.atan2((slid.x - car.x) * lead, (slid.z - car.z) * lead);
  return { ...slid, heading: turnToward(car.heading, along, share * SCRAPE_TURN), speed: next.speed * share };
}

/**
 * 車の円に、何の車かを付ける。owner は車そのもので、ぶつかった相手を見分けるのに使う。
 * 列挙されると、ブラウザの確認が円を値で受け取るときに、見た目の部品まで辿って失敗する。
 */
export const ownedCircles = (circles: Circle[], kind: string, owner: object): Circle[] =>
  circles.map((c) => Object.defineProperty({ ...c, kind }, "owner", { value: owner }));

/** 壊す、戻すの単位。いくつかの円でできた物や車は、同じ値になる。 */
export const idOf = (obstacle: Obstacle) => obstacle.owner ?? obstacle.id ?? obstacle;

/** 衝突を数える単位。円を並べた壁は、円ごとに数えないよう group でまとめる。 */
export const keyOf = (obstacle: Obstacle) => obstacle.owner ?? obstacle.group ?? obstacle.id ?? obstacle;

const radiusOf = (o: Obstacle) => ("r" in o ? o.r : 0);

/** 車の円から相手の表面までのすき間（重なると負）と、相手へ向かう向き。 */
function reachTo(c: Point, o: Obstacle) {
  const inBox = !("r" in o) && c.x > o.minX && c.x < o.maxX && c.z > o.minZ && c.z < o.maxZ;
  const near = "r" in o ? o : inBox ? { x: (o.minX + o.maxX) / 2, z: (o.minZ + o.maxZ) / 2 }
    : { x: Math.max(o.minX, Math.min(c.x, o.maxX)), z: Math.max(o.minZ, Math.min(c.z, o.maxZ)) };
  const distance = Math.hypot(near.x - c.x, near.z - c.z) || 1e-9;
  return {
    gap: (inBox ? 0 : distance - radiusOf(o)) - CAR_RADIUS,
    direction: { x: (near.x - c.x) / distance, z: (near.z - c.z) / distance },
  };
}

// 車の中心から、これより遠い物はどちらの円も届かない。毎コマの割り当てを減らすために先に捨てる
const REACH = CIRCLE_OFFSET + CAR_RADIUS + CONTACT_MARGIN;

function isFar({ x, z }: Point, o: Obstacle) {
  const dx = ("r" in o ? o.x : Math.max(o.minX, Math.min(x, o.maxX))) - x;
  const dz = ("r" in o ? o.z : Math.max(o.minZ, Math.min(z, o.maxZ))) - z;
  return dx * dx + dz * dz > (REACH + radiusOf(o)) ** 2;
}

/** 車の近くにある物ごとに、一番強く向かっている所を調べる。重なっていない物の hit は null。 */
function contactsOf(car: CarState, obstacles: Obstacle[]) {
  const near = obstacles.filter((o) => !isFar(car, o));
  const found = new Map<unknown, { key: unknown; hit: Contact | null }>();
  if (!near.length) return found;
  const f = forwardOf(car.heading);
  for (const c of carCircles(car)) {
    for (const o of near) {
      const { gap, direction } = reachTo(c, o);
      if (gap >= CONTACT_MARGIN) continue;
      const id = idOf(o);
      const contact = found.get(id) ?? { key: keyOf(o), hit: null };
      found.set(id, contact);
      if (gap >= 0) continue;
      const speed = Math.max(0, car.speed * (f.x * direction.x + f.z * direction.z));
      const depth = Math.max(-gap, contact.hit?.depth ?? 0);
      if (contact.hit && speed <= contact.hit.speed) {
        contact.hit.depth = depth;
        continue;
      }
      const surface = gap + CAR_RADIUS;
      const point = { x: c.x + direction.x * surface, z: c.z + direction.z * surface };
      contact.hit = { target: o, speed, impact: speed, direction, point, depth };
    }
  }
  return found;
}

/**
 * 車の位置と向き pose を、障害物に重ならないように直す。pose を書き換える。
 * onPush は押し戻しのたびに、その向きと大きさを受け取る。
 */
export function settleCar(pose: Pose, obstacles: Obstacle[], bounds: Bounds, onPush: (push: Point, facing: number) => void) {
  for (let i = 0; i < 3; i++) {
    const [front, back] = carCircles(pose).map((c) => {
      const p = resolvePosition(c, obstacles, bounds, CAR_RADIUS);
      return { x: p.x - c.x, z: p.z - c.z };
    });
    const f = forwardOf(pose.heading);
    const l = leftOf(pose.heading);
    const along = (d: Point) => d.x * f.x + d.z * f.z;
    const across = (d: Point) => d.x * l.x + d.z * l.z;
    const push = { x: front.x + back.x, z: front.z + back.z };
    if (Math.hypot(push.x, push.z) < 1e-6) break;

    const lengthwise = along(front) + along(back);
    const sideways = (across(front) + across(back)) / 2;
    pose.x += f.x * lengthwise + l.x * sideways;
    pose.z += f.z * lengthwise + l.z * sideways;
    pose.heading += (across(front) - across(back)) / (2 * CIRCLE_OFFSET);
    onPush(push, pose.heading - (across(front) - across(back)) / (2 * CIRCLE_OFFSET));
  }
}

/**
 * 障害物から押し戻す。斜めに当たったら壁に沿って滑り、正面なら止まる。
 * yields(contact, car) は、押せる相手なら { impact, circles, keep } を返す（shove.ts）。circles がなければ相手は動かない。
 * fragilityOf(obstacle) が {speed, drag} を返す相手は、その速さ以上で向かうと押し戻さずに壊し、速さを drag の割合だけ失う。
 *
 * 返す車の状態には、次の2つが付く。相手へ向かう向きの速さが speed、相手も動くときの相対の速さが impact
 * （動かない相手は speed と同じ）、相手の表面の当たった位置が point。
 * - contacts: このコマで重なっていて壊れなかった相手の { target, speed, impact, direction, point }。触れている間は毎コマ入る
 * - hits: このコマで起きた衝突の { target, speed, impact, direction, point, broke }。触れ続けている相手は二度は入らない
 */
export function collideCar<T extends CarState>(
  car: T, obstacles: Obstacle[], bounds: Bounds,
  fragilityOf: (obstacle: Obstacle) => { speed: number; drag: number } | null = () => null,
  yields: (contact: Contact, car: T) => { impact: number; circles?: Circle[]; keep?: number } | null = () => null,
) {
  let { speed } = car;
  const pose = { x: car.x, z: car.z, heading: car.heading };
  const moved = new Map<unknown, Circle[]>();
  const hits: Hit[] = [];
  const contacts: Contact[] = [];
  const touching = new Set<unknown>();
  const broken = new Set<unknown>();
  const fresh = new Map<unknown, Contact>();
  for (const [id, { key, hit }] of contactsOf(car, obstacles)) {
    const fragility = hit && fragilityOf(hit.target);
    if (fragility && hit.speed >= fragility.speed) {
      broken.add(id);
      speed *= 1 - fragility.drag;
      hits.push({ ...hit, broke: true });
      continue;
    }
    if (hit) {
      contacts.push(hit);
      const result = yields(hit, car);
      if (result) hit.impact = result.impact;
      if (result?.circles) {
        moved.set(id, result.circles);
        speed *= result.keep;
      }
    }
    // 数えた相手は、少し離れるまで覚えておく
    if (car.touching?.has(key)) touching.add(key);
    // 速さ0で触れただけでは数えない。数えると、そこから踏み込んだ衝突が抜ける
    else if (hit && hit.speed > 0 && !(fresh.get(key)?.speed >= hit.speed)) fresh.set(key, hit);
  }
  for (const [key, hit] of fresh) {
    touching.add(key);
    hits.push({ ...hit, broke: false });
  }
  const solid = broken.size || moved.size
    ? obstacles.filter((o) => !broken.has(idOf(o)) && !moved.has(idOf(o))).concat(...moved.values())
    : obstacles;
  settleCar(pose, solid, bounds, (push, facingWhen) => {
    const f = forwardOf(facingWhen);
    const facing = (push.x * f.x + push.z * f.z) / Math.hypot(push.x, push.z);
    if (speed * facing < 0) speed *= 1 - facing ** 2;
  });
  return { ...car, ...pose, speed, hits, contacts, touching };
}

/** 乗り込める近さ。車の端からの距離。 */
export const BOARD_DISTANCE = 1.1;
// これより離れた車には、どこからも乗れない。車の長さの半分と BOARD_DISTANCE の和より大きくする
const OUT_OF_REACH = 6;

interface Boardable { state: Point; damage: { wrecked: boolean }; distanceTo(p: Point): number }

/** p から乗れる、いちばん近い車。なければ null。 */
export function boardable<T extends Boardable>(cars: T[], p: Point): T | null {
  // 毎刻み聞かれるので、遠い車は、当たりの円を作る前に外す
  const [car] = cars.filter(({ damage, state }) => !damage.wrecked && Math.hypot(state.x - p.x, state.z - p.z) < OUT_OF_REACH)
    .sort((a, b) => a.distanceTo(p) - b.distanceTo(p));
  return car?.distanceTo(p) < BOARD_DISTANCE ? car : null;
}
