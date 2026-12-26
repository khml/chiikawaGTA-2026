// そりの進み方、時間を競う依頼、ジャンプ台で跳んだ長さ、記録の決まり。描画に依存しない。
import type { Drawer } from "../../drawer.ts";
import { rampHeight } from "../../loose.ts";
import type { Mission, Play, Player } from "../../missions.ts";
import { type Bounds, type Obstacle, type Point, resolvePosition } from "../../movement.ts";
import type { Ramp } from "../../physics.ts";
import { gradeAlong, groundAt } from "../../terrain.ts";
import { RESERVED } from "./reserved.ts";

/** エリアの中心から、そりが行ける所の端まで。通路の口も含めて、そりはエリアから出ない。 */
export const SLED_LIMIT = 41;
export const SLED_RADIUS = 0.45;
export const SLED_MAX = 8;
/** 足でこぐ速さ。どの坂でも上れるので、滑れない所に取り残されない。 */
export const PUSH_SPEED = 1.6;
const PUSH_ACCELERATION = 4;
const GRAVITY = 9.8;
// 坂の傾きが速さになる割合
const SLOPE_GAIN = 0.7;
const FRICTION = 0.8;
const DRAG = 0.035;
const BRAKE = 5;
const TURN = 2.4;
const TURN_LOSS = 0.13;
/** 固い物へ、これより速く向かうと転ぶ。 */
const TUMBLE_FROM = 2.5;
export const TUMBLE_SECONDS = 1.2;
/** ジャンプ台の先で、これより速ければ宙に浮く。 */
const TAKEOFF_FROM = 2;
// 飛び出すときの上向きの速さは、進む速さのこの割合
const LIFT = 0.3;
export const MIN_JUMP = 0.5;

export const JUMP_NAMES = ["西の台", "中の台", "南の台"];

export interface SledState extends Point {
  heading: number;
  speed: number;
  /** 宙にいる間だけある。jump は、どのジャンプ台から出たか。 */
  air: { y: number; vy: number; jump: number; from: Point } | null;
  /** 転んでから起き上がるまでの残り秒数。 */
  down: number;
}
export interface SledInput { steer: number; push: boolean; brake: boolean }
export interface SledWorld {
  /** 動かない物。速く当たると転ぶ。 */
  obstacles: Obstacle[];
  /** 町の車と住人。当たっても止まるだけ。 */
  movers?: Obstacle[];
  bounds: Bounds;
  ramps: Ramp[];
}
export type SledEvent = { type: "tumble" } | { type: "jump"; jump: number; length: number };

export const createSled = ({ x, z }: Point, heading: number): SledState => ({ x, z, heading, speed: 0, air: null, down: 0 });

export const headingTo = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

/** そりの足元の高さ。宙では、その高さ。 */
export const sledHeight = (sled: SledState, ramps: Ramp[]) => sled.air?.y ?? groundAt(sled.x, sled.z) + rampHeight(ramps, sled);

/** from から to へ動いて、ジャンプ台の先端を前へ越えたら、その番号。越えていなければ -1。 */
export function crossedLip(ramps: Ramp[], from: Point, to: Point) {
  return ramps.findIndex(({ x, z, heading, width, length }) => {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const [before, after] = [from, to].map((p) => ({
      along: (p.x - x) * sin + (p.z - z) * cos, across: (p.x - x) * cos - (p.z - z) * sin,
    }));
    return before.along > length / 2 && before.along < length && after.along >= length && Math.abs(after.across) < width / 2;
  });
}

/** 1刻み進める。sled を書き換え、起きたことを返す。 */
export function stepSled(sled: SledState, input: SledInput, dt: number, { obstacles, movers = [], bounds, ramps }: SledWorld): SledEvent | null {
  if (sled.down > 0) {
    sled.down = Math.max(0, sled.down - dt);
    return null;
  }
  const { air } = sled;
  if (!air) {
    const before = sled.speed;
    const grade = gradeAlong(sled.x, sled.z, Math.sin(sled.heading), Math.cos(sled.heading), 0.7);
    let speed = before - (grade * GRAVITY * SLOPE_GAIN + DRAG * before * before + (input.brake ? BRAKE : 0)) * dt;
    // 止まっているそりは、下り坂の勢いが雪や草の抵抗に勝つときだけ動き出す
    speed = Math.max(0, speed - FRICTION * dt);
    if (input.push && !input.brake) speed = Math.max(speed, Math.min(PUSH_SPEED, before + PUSH_ACCELERATION * dt));
    sled.speed = Math.min(SLED_MAX, speed);
    sled.heading += input.steer * Math.max(0.6, TURN - sled.speed * TURN_LOSS) * dt;
  }

  const [fx, fz] = [Math.sin(sled.heading), Math.cos(sled.heading)];
  const from = { x: sled.x, z: sled.z };
  const wanted = { x: sled.x + fx * sled.speed * dt, z: sled.z + fz * sled.speed * dt };
  const fixed = resolvePosition(wanted, obstacles, bounds, SLED_RADIUS);
  const to = movers.length ? resolvePosition(fixed, movers, bounds, SLED_RADIUS) : fixed;
  Object.assign(sled, to);

  // 押し戻された向きへ向かっていた分だけ、速さを失う
  const againstness = (a: Point, b: Point) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    return length < 1e-6 ? 0 : Math.max(0, -((b.x - a.x) * fx + (b.z - a.z) * fz) / length);
  };
  const hard = againstness(wanted, fixed);
  if (hard * sled.speed > TUMBLE_FROM) {
    Object.assign(sled, { speed: 0, air: null, down: TUMBLE_SECONDS });
    return { type: "tumble" };
  }
  sled.speed *= 1 - Math.max(hard, againstness(fixed, to)) ** 2;

  if (!air) {
    const jump = crossedLip(ramps, from, sled);
    if (jump < 0 || sled.speed < TAKEOFF_FROM) return null;
    const lip = ramps[jump];
    sled.air = { y: groundAt(from.x, from.z) + rampHeight(ramps, from) || lip.height, vy: sled.speed * LIFT, jump, from };
    return null;
  }
  air.vy -= GRAVITY * dt;
  air.y += air.vy * dt;
  if (air.y > groundAt(sled.x, sled.z) + rampHeight(ramps, sled)) return null;
  sled.air = null;
  const length = Math.hypot(sled.x - air.from.x, sled.z - air.from.z);
  return length < MIN_JUMP ? null : { type: "jump", jump: air.jump, length };
}

// 台の先を出てから、これだけたっても車輪が浮かなければ、跳んでいない
const ROLL_SECONDS = 0.5;
// 宙にいるまま、これより長ければ、横倒しや置き直しとみなす
const FLIGHT_SECONDS = 4;
// 1刻みにこれより動いたら、走ったのではなく置き直された
const PLACED_METERS = 1;

/** 車がジャンプ台から跳んだ長さを測る。車の位置と、車輪が地面に触れているかを毎刻み渡す。 */
export class JumpMeter {
  ramps: Ramp[];
  last: Point | null = null;
  flight: { jump: number; from: Point; airborne: boolean; time: number } | null = null;

  constructor(ramps: Ramp[]) {
    this.ramps = ramps;
  }

  reset() {
    this.last = null;
    this.flight = null;
  }

  /** 車輪で着地した刻みに { jump, length } を返す。 */
  update(dt: number, { x, z }: Point, grounded: boolean) {
    const { last, flight } = this;
    this.last = { x, z };
    if (!last || Math.hypot(x - last.x, z - last.z) > PLACED_METERS) {
      this.flight = null;
      return null;
    }
    if (!flight) {
      const jump = crossedLip(this.ramps, last, this.last);
      if (jump >= 0) this.flight = { jump, from: this.last, airborne: false, time: 0 };
      return null;
    }
    flight.time += dt;
    if (!grounded) flight.airborne = true;
    else if (flight.airborne) {
      this.flight = null;
      const length = Math.hypot(x - flight.from.x, z - flight.from.z);
      return length < MIN_JUMP ? null : { jump: flight.jump, length };
    }
    if (flight.time > (flight.airborne ? FLIGHT_SECONDS : ROLL_SECONDS)) this.flight = null;
    return null;
  }
}

export type CourseId = "easy" | "fast";
export type Rider = "car" | "sled";
export interface SledRecords { jumps: Record<Rider, number[]>; times: Record<CourseId, number> }

// これより大きい値は、町の広さでは出ないので、壊れた記録とみなす
const MOST = 1000;
const valid = (n: unknown) => (typeof n === "number" && n > 0 && n < MOST ? n : 0);

/** 保存した記録を読む。0 はまだ記録がないこと。前の版の記録や壊れた値は、無かったことにする。 */
export function readRecords(saved: any): SledRecords {
  const jumps = (kind: Rider) => JUMP_NAMES.map((_, i) => valid(saved?.jumps?.[kind]?.[i]));
  return { jumps: { car: jumps("car"), sled: jumps("sled") }, times: { easy: valid(saved?.times?.easy), fast: valid(saved?.times?.fast) } };
}

export class SledBook {
  drawer: Drawer;
  records: SledRecords;

  constructor(drawer: Drawer) {
    this.drawer = drawer;
    this.records = readRecords(drawer.read());
  }

  /** 新しいいちばんなら true。 */
  jumped(rider: Rider, jump: number, length: number) {
    if (length <= this.records.jumps[rider][jump]) return false;
    this.records.jumps[rider][jump] = length;
    this.drawer.write(this.records);
    return true;
  }

  /** 新しいいちばんなら true。 */
  timed(course: CourseId, seconds: number) {
    const best = this.records.times[course];
    if (best && seconds >= best) return false;
    this.records.times[course] = seconds;
    this.drawer.write(this.records);
    return true;
  }
}

export interface CoursePlay extends Play {
  course: CourseId;
  /** そりに乗っている間、遊びの側が true にする。 */
  riding: boolean;
  elapsed: number;
  /** ゴールしたとき、成功の知らせに添える言葉を返す。 */
  goal?(seconds: number): string;
}

/** 旗の所を順に通る。gates は町の座標で、最後がゴール。 */
export function coursePlay(course: CourseId, gates: Point[], radius: number): CoursePlay {
  let next = 0;
  return {
    course,
    riding: false,
    elapsed: 0,
    get targets() {
      return [gates[next]];
    },
    update(dt: number, player: Player) {
      // 受けた直後や、開き直して続ける直後は、まだ乗せてもらう前
      if (!this.riding) return null;
      this.elapsed += dt;
      if (Math.hypot(player.x - gates[next].x, player.z - gates[next].z) >= radius) return null;
      if (next < gates.length - 1) {
        next++;
        return null;
      }
      return { type: "done", note: this.goal?.(this.elapsed) };
    },
  };
}

/** そりを借りる所。小屋の前。 */
export const COUNTER = { x: -5.6, z: -8.4 };
/** 小屋の建物。借りる所と2つのコースの出発点を、ふさがない大きさ。 */
export const HUT = { x: -7, z: -9.6, r: 1 };

export const COURSES: Record<CourseId, { name: string; points: Point[]; radius: number; seconds: number; reward: number }> = {
  easy: { name: "やさしいコース", points: RESERVED.sledCourses.easy, radius: 3, seconds: 30, reward: 150 },
  fast: { name: "はやいコース", points: RESERVED.sledCourses.fast, radius: 2.4, seconds: 16, reward: 220 },
};

/** 山の area.ts の missions に足す。そり小屋の画面から受けるので、順番にも住人にも入れない。 */
export const SLED_MISSIONS: Mission[] = (Object.keys(COURSES) as CourseId[]).map((id) => {
  const { name, points, radius, seconds, reward } = COURSES[id];
  return {
    title: `そりくだり・${name}`, own: true, flat: true, start: { ...COUNTER }, seconds, reward,
    // 借りに行き、滑って、歩いて戻る分
    estimate: 30,
    retry: "そり小屋で、もう一度受けられるよ",
    stages: [{
      text: "旗の間を通って、ふもとまですべろう", short: "旗の間をすべる", onFoot: true,
      targets: points.slice(1).map((p) => ({ ...p })),
      play: (gates: Point[]) => coursePlay(id, gates, radius),
    }],
  };
});
