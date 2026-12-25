// 描画に依存しない、町を1周するバスの時刻、進み方、道をふさがれたときの抜け方。
import { exitSpots } from "./exit.ts";
import { pointOn, polyline } from "./layout.ts";
import type { Bounds, Circle, Obstacle, Point } from "./movement.ts";
import type { Light } from "./signals.ts";
import type { Segment } from "./traffic.ts";
import type { Pose } from "./vehicle.ts";
import { forwardOf, leftOf } from "./vehicle.ts";

export interface Line { points: Point[]; lengths: number[]; length: number }
export interface Stop extends Point { id: string; name: string }
/** 信号の停止線。at は線の上の道のり。 */
export interface StopLine { at: number; light: Light }
/** cars は動いている町の車、things はそのほかの車と人、walls は動かない物。 */
export interface Road { cars: Circle[]; things: Circle[]; walls: Obstacle[]; signals?: StopLine[] }
export type BusEvent = "arrived" | "departed" | "skipped" | null;
type Seen = (p: Point) => boolean;
interface Detour { from: number; side: number; length: number }
type Cause = "car" | "thing";

export const BUS_SPEED = 4;
export const STOP_DWELL = 7;
// 町の車が壊れて道の脇へ寄ったとき（traffic.ts の SHOULDER）に、横を通れる幅にする
export const BUS_RADIUS = 0.8;
const BODY = [1.1, 0, -1.1];
const ACCELERATION = 2;
const BRAKE = 4;
const LOOK = 5;
const STEP = 0.25;
const GAP = 0.4;
// 町の車が作り直される時間（traffic.ts の STUCK_SECONDS）より先に下がると、向き合いがほどける
const BACK_AFTER = 4;
const BACK_METERS = 4;
const BACK_SPEED = 1.2;
// 曲がり角で町の車と斜めに並ぶと、数cmかすらないと下がれず、どちらも動けなくなる。町の車どうしが譲るとき（traffic.ts の YIELD_OVERLAP）と同じ深さまで許す
const BACK_OVERLAP = 0.15;
const HOLD_SECONDS = 3;
const DETOUR_AFTER = 5;
// 停めた車の後ろで町の車が詰まったままなら、下がっても空かないので、まとめて追い越す
const DETOUR_PAST_CAR = 11;
// 短い方から試す。長いのは、停めた車の後ろに町の車が並んだとき
const DETOUR_LENGTHS = [18, 28, 40];
const DETOUR_RAMP = 4;
// 正が道の中央側（対向車線）、負が路肩側
const DETOUR_SIDES = [2.6, -1.8];
// これだけ進めなければ、映っていない間に先へ移す。映っていても、長すぎれば移す
const SKIP_UNSEEN = 20;
const SKIP_ANYWAY = 45;
const BUMP_SECONDS = 2;
const PROGRESS = 2;
// 町の車より車体が長い分、停止線の手前に止まる
const NOSE = 0.6;
const LINE_SLACK = 0.1;
// 停止線から、渡り終えた車体の中心まで
const CROSSED = [11, 12.5, 14];
// 渡った先が長くふさがったままなら、入ってから、よけるか先へ移る
const ROOM_PATIENCE = 12;
// 赤の停止線までがこれより短ければ、止まっているのは信号待ちとみなす。間に町の車が並ぶ分を見込む
const WAITING_REACH = 25;

const mod = (value: number, size: number) => ((value % size) + size) % size;

/** 分かれ目の名前の順に、町の車が走る線と曲がり道をつないだ、閉じた線。 */
export function loopLine(lanes: Segment[], paths: Segment[], names: string[]): Line {
  const laneOf = (i: number) => lanes.find((l) => l.from === names[i % names.length] && l.to === names[(i + 1) % names.length]);
  const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z) < 1e-6;
  const points = names.flatMap((_, i) => {
    const lane = laneOf(i);
    const next = laneOf(i + 1);
    const turn = paths.find((p) => p.kind === "turn" && near(p.points[0], lane.points.at(-1)) && near(p.points.at(-1), next.points[0]));
    return [...lane.points, ...turn.points.slice(1, -1)];
  });
  return polyline([...points, points[0]]);
}

/** 線の上で、信号の手前に止まる所。lane は、色を尋ねるための車線。 */
export function stopLines(line: Line, lanes: Segment[], names: string[]): { at: number; lane: Segment }[] {
  return names.flatMap((from, i) => lanes.filter((lane) => lane.approach && lane.from === from && lane.to === names[(i + 1) % names.length]))
    .map((lane) => ({ lane, at: nearestOn(line, pointOn(lane, lane.length - lane.stop - NOSE)) }));
}

interface MovingTown { traffic: { circles: Circle[]; lightFor(lane: Segment): Light } }

/**
 * バスから見た、道の上の動く物。near は、いま動いている町。
 * 遠い町の車、信号、草原のバスは止まったままなので、数に入れると、町を渡るバスがそこで行き詰まる。
 */
export function trafficNear<Town extends MovingTown>(near: Town[], meadow: Town, lines: { at: number; lane: Segment }[], otherBus: Circle[]) {
  const awake = near.includes(meadow);
  return {
    cars: [...near.flatMap(({ traffic }) => traffic.circles), ...(awake ? otherBus : [])],
    signals: awake ? lines.map(({ at, lane }) => ({ at, light: meadow.traffic.lightFor(lane) })) : [],
  };
}

/** 線の上で、p に一番近い所の道のり。 */
function nearestOn(line: Line, p: Point) {
  let best = 0;
  let nearest = Infinity;
  for (let d = 0; d < line.length; d += 0.1) {
    const q = pointOn(line, d);
    const gap = Math.hypot(q.x - p.x, q.z - p.z);
    if (gap < nearest) [nearest, best] = [gap, d];
  }
  return best;
}

function gapTo(o: Obstacle, p: Point) {
  if ("r" in o) return Math.hypot(o.x - p.x, o.z - p.z) - o.r - BUS_RADIUS;
  return Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)) - BUS_RADIUS;
}

/** 道にいる車（Road の cars）には、もう1台のバスも入っている。 */
const isBus = (o: Circle) => "kind" in o && o.kind === "bus";

const bodyGap = (circles: Circle[], o: Obstacle) => Math.min(...circles.map((c) => gapTo(o, c)));

export class Bus {
  line: Line;
  stops: Stop[];
  /** 停留所の、線の上の道のり。 */
  marks: number[];
  distance: number;
  speed = 0;
  /** 停車中の停留所の番号。走っている間は null。 */
  at: number | null;
  /** 次に止まる停留所の番号。 */
  next: number;
  dwell = STOP_DWELL;
  /** 進めないでいる秒数。少し進むまで数え続ける。 */
  stalled = 0;
  detour: Detour | null = null;
  /** 渡った先が空くのを、青で待っている秒数。 */
  private waited = 0;
  private gone = 0;
  private cause: Cause = "thing";
  private back = 0;
  private hold = 0;
  private backed = 0;

  /** 空いた道を走る速さ。 */
  private cruise: number;

  constructor(line: Line, stops: Stop[], start = 0, cruise = BUS_SPEED) {
    this.line = line;
    this.cruise = cruise;
    this.stops = stops;
    this.marks = stops.map((stop) => nearestOn(line, stop));
    this.distance = this.marks[start];
    this.at = start;
    this.next = (start + 1) % stops.length;
  }

  private lateral(d: number, detour = this.detour) {
    if (!detour) return 0;
    const u = mod(d - detour.from, this.line.length);
    if (u > detour.length) return 0;
    return detour.side * Math.min(1, u / DETOUR_RAMP, (detour.length - u) / DETOUR_RAMP);
  }

  private spot(d: number, detour = this.detour): Point {
    const at = mod(d, this.line.length);
    const p = pointOn(this.line, at);
    const side = this.lateral(at, detour);
    if (!side) return p;
    const a = pointOn(this.line, mod(at - 0.3, this.line.length));
    const b = pointOn(this.line, mod(at + 0.3, this.line.length));
    const left = leftOf(Math.atan2(b.x - a.x, b.z - a.z));
    return { x: p.x - left.x * side, z: p.z - left.z * side };
  }

  pose(d = this.distance, detour = this.detour): Pose {
    const front = this.spot(d + 1, detour);
    const rear = this.spot(d - 1, detour);
    return { ...this.spot(d, detour), heading: Math.atan2(front.x - rear.x, front.z - rear.z) };
  }

  circles(pose: Pose = this.pose()): Circle[] {
    const f = forwardOf(pose.heading);
    return BODY.map((along) => ({ x: pose.x + f.x * along, z: pose.z + f.z * along, r: BUS_RADIUS, kind: "bus" }));
  }

  /** 向き way へ進んだときに、ぶつからずに行ける長さと、ふさいでいる物の種類。 */
  private clearance(road: Road, way: 1 | -1) {
    const here = this.circles();
    const { x, z } = here[1];
    const near = [["car", road.cars], ["thing", road.things]].flatMap(([cause, list]) => (list as Circle[])
      .filter((o) => Math.hypot(o.x - x, o.z - z) < LOOK + 4)
      // すでに触れている相手から離れる動きは止めない
      .map((o) => ({ cause: cause as Cause, o, now: bodyGap(here, o) })));
    for (let s = STEP; near.length && s <= LOOK; s += STEP) {
      const body = this.circles(this.pose(this.distance + way * s));
      const hit = near.find(({ cause, o, now }) => {
        const graze = way < 0 && cause === "car" && !isBus(o) ? BACK_OVERLAP : 0;
        const gap = bodyGap(body, o);
        return gap < -graze && gap < now - 0.01;
      });
      if (hit) return { clear: Math.max(0, s - STEP - GAP), cause: hit.cause };
    }
    return { clear: Infinity, cause: null };
  }

  private free(d: number, obstacles: Obstacle[], margin: number, detour: Detour | null = null) {
    const body = this.circles(this.pose(d, detour));
    return obstacles.every((o) => bodyGap(body, o) > margin);
  }

  private remaining(to: number) {
    return mod(this.marks[to] - this.distance, this.line.length);
  }

  /** 次の信号の停止線までの長さ。もう止まりきれないか、信号がなければ Infinity。 */
  private toLine(signals: StopLine[] = []) {
    const braking = this.speed ** 2 / (4 * BRAKE);
    return signals.map(({ at, light }) => {
      // 停止線にぴったり止まると、わずかに越えた分で1周先の線とみなしてしまう
      const left = mod(at - this.distance + LINE_SLACK, this.line.length) - LINE_SLACK;
      return { at, light, left: light !== "red" && left < braking ? Infinity : Math.max(0, left) };
    }).reduce((a, b) => (a.left <= b.left ? a : b), { at: 0, light: "green" as Light, left: Infinity });
  }

  /** 信号を渡った先に、車体が収まる空きがあるか。空かないまま入ると、長い車体が残って、どの向きの車も渡れなくなる。 */
  private hasRoomPast(at: number, { cars, things }: Road) {
    const taken = [...cars, ...things];
    return CROSSED.every((d) => this.free(at + d, taken, 0));
  }

  /** その停留所に着くまでの、おおよその秒数。停車中なら0。 */
  eta(stop: number) {
    if (this.at === stop) return 0;
    const between = mod(stop - this.next, this.stops.length);
    // 停車のたびに、止まる分と走り出す分で余分にかかる
    const braking = this.cruise / ACCELERATION / 2 + this.cruise / BRAKE / 2;
    return (this.at === null ? 0 : this.dwell) + this.remaining(stop) / this.cruise + between * (STOP_DWELL + braking) + braking;
  }

  /** ぶつけられたら、少し止まってから走り出す。 */
  bump() {
    this.hold = Math.max(this.hold, BUMP_SECONDS);
    this.speed = 0;
  }

  private arrive(stop: number) {
    Object.assign(this, { distance: this.marks[stop], speed: 0, at: stop, next: (stop + 1) % this.stops.length, dwell: STOP_DWELL, stalled: 0, gone: 0, back: 0, detour: null });
  }

  /** 線の上の d へ移し、その先の停留所へ向かう。 */
  private moveTo(d: number) {
    Object.assign(this, { distance: mod(d, this.line.length), speed: 0, at: null, stalled: 0, gone: 0, back: 0, hold: 0, detour: null });
    this.next = this.stops.map((_, i) => i).reduce((a, b) => (this.remaining(a) <= this.remaining(b) ? a : b));
  }

  /** 早送りで stop へ移す。停留所がふさがっていれば、手前の空いた所から入る。 */
  warp(stop: number, road: Road) {
    const taken = [...road.cars, ...road.things];
    let back = 0;
    while (back < this.line.length && !this.free(this.marks[stop] - back, taken, 0.2)) back += 1;
    if (!back) this.arrive(stop);
    else this.moveTo(this.marks[stop] - back);
    return !back;
  }

  private tryDetour(road: Road) {
    const taken = [...road.cars, ...road.things, ...road.walls];
    const here = this.circles();
    const already = taken.filter((o) => bodyGap(here, o) <= 0);
    const others = taken.filter((o) => !already.includes(o));
    for (const length of DETOUR_LENGTHS) {
      for (const side of DETOUR_SIDES) {
        const detour = { from: this.distance, side, length };
        let clear = true;
        for (let s = 0.5; clear && s <= length; s += 0.5) clear = this.free(this.distance + s, others, 0.05, detour);
        if (clear) return void (this.detour = detour);
      }
    }
  }

  private skip(road: Road, seen: Seen, anyway: boolean) {
    const taken = [...road.cars, ...road.things];
    for (let s = 8; s < this.line.length; s += 1) {
      const d = this.distance + s;
      if (!this.free(d, taken, 1.5) || (!anyway && seen(this.spot(d)))) continue;
      this.moveTo(d);
      return true;
    }
    return false;
  }

  update(dt: number, road: Road, seen: Seen = () => false): BusEvent {
    if (this.at !== null) {
      this.dwell -= dt;
      if (this.dwell > 0) return null;
      this.at = null;
      return "departed";
    }
    if (this.hold > 0) {
      this.hold -= dt;
      this.speed = 0;
      return null;
    }
    if (this.back > 0) return this.reverse(dt, road);

    const ahead = this.clearance(road, 1);
    const line = this.toLine(road.signals);
    const isRed = line.light !== "green";
    const noRoom = !isRed && line.left < LOOK && this.waited < ROOM_PATIENCE && !this.hasRoomPast(line.at, road);
    const clear = Math.min(ahead.clear, isRed || noRoom ? line.left : Infinity);
    const { cause } = ahead;
    const toStop = this.remaining(this.next);
    const safe = Math.min(this.cruise, Math.sqrt(2 * BRAKE * 0.7 * clear), Math.sqrt(2 * BRAKE * 0.7 * toStop) + 0.3);
    this.speed = safe < this.speed ? Math.max(safe, this.speed - BRAKE * 2 * dt) : Math.min(safe, this.speed + ACCELERATION * dt);
    if (clear < 0.02) this.speed = 0;
    const step = this.speed * dt;
    if (step > 0 && toStop <= step + 0.02) {
      this.arrive(this.next);
      return "arrived";
    }
    this.distance = mod(this.distance + step, this.line.length);
    if (this.detour && mod(this.distance - this.detour.from, this.line.length) > this.detour.length) this.detour = null;

    if (cause) this.cause = cause;
    if (line.left > LOOK) this.waited = 0;
    if (this.speed < 0.05 && noRoom) this.waited += dt;
    // 信号待ちまで詰まりとして数えると、赤のたびに下がり始める
    if (this.speed < 0.05 && (noRoom || (isRed && line.left < WAITING_REACH))) return null;
    if (this.speed < 0.05) this.stalled += dt;
    else if (this.stalled) {
      this.gone += step;
      // 下がった分を戻っただけでは、抜けたことにしない
      if (this.gone > PROGRESS + this.backed) Object.assign(this, { stalled: 0, gone: 0, backed: 0 });
    }
    return this.speed < 0.05 ? this.unstick(dt, road, seen) : null;
  }

  private unstick(dt: number, road: Road, seen: Seen): BusEvent {
    const passed = (limit: number) => this.stalled >= limit && this.stalled - dt < limit;
    const every = (first: number) => this.stalled >= first && Math.floor(this.stalled - first) !== Math.floor(this.stalled - dt - first);
    if (every(SKIP_UNSEEN) && this.skip(road, seen, this.stalled >= SKIP_ANYWAY)) return "skipped";
    if (this.cause === "car" && passed(BACK_AFTER)) {
      this.back = BACK_METERS;
      this.backed = 0;
    } else if (every(this.cause === "thing" ? DETOUR_AFTER : DETOUR_PAST_CAR) && !this.detour) this.tryDetour(road);
    return null;
  }

  /** 町の車と向き合ったら、少し下がって待つ。 */
  private reverse(dt: number, road: Road): BusEvent {
    this.stalled += dt;
    const step = Math.min(this.back, BACK_SPEED * dt);
    const open = this.clearance(road, -1).clear > 0.05;
    if (open) {
      this.distance = mod(this.distance - step, this.line.length);
      this.backed += step;
      this.gone = 0;
    }
    this.speed = 0;
    this.back = open ? this.back - step : 0;
    if (this.back <= 0) this.hold = HOLD_SECONDS;
    return null;
  }
}

/** 停留所や車体の位置から、向きに沿って along、道と反対側へ away ずれた点。 */
export function besideStop({ x, z, heading }: Pose, along: number, away = 0): Point {
  const f = forwardOf(heading);
  const left = leftOf(heading);
  return { x: x + f.x * along - left.x * away, z: z + f.z * along - left.z * away };
}

/**
 * count 人の降りる場所。stop があれば停留所の前を、道の途中なら車体の両脇を先に試す。
 * pose は降りるときのバスの位置。walls にバス自身を入れると、車内から一歩も出られない扱いになる。
 */
export function alightSpots(bus: Bus, pose: Pose, stop: Pose | null, count: number,
  { walls, others, bounds }: { walls: Obstacle[]; others: Circle[]; bounds: Bounds }) {
  const exits = () => (stop
    ? [0, -0.9, 0.9, -1.8].map((along) => besideStop(stop, along, -0.5))
    : [1.8, -1.8].flatMap((away) => [0, 0.9, -0.9].map((along) => besideStop(pose, along, away))));
  // 大通りの停留所は車線から離れていて、バスを起点にすると exitSpots の調べる範囲を出るので、停留所の道側を起点にする
  const state = stop ? { ...besideStop(stop, 0, -2.5), heading: stop.heading } : pose;
  return exitSpots({ state, exits }, count, { walls, others: [...others, ...bus.circles(pose)], bounds, space: 0.38 });
}

/** 住人の乗り降り。停留所で待ち、2つ先で降り、少し歩いてから、また別の停留所で待つ。 */
export interface Passenger { state: "waiting" | "riding" | "leaving"; stop: number; left: number }

export const LEAVE_SECONDS = 5;

export function createPassengers(stops: number, count = 2): Passenger[] {
  return Array.from({ length: count }, (_, i) => ({ state: "waiting", stop: (1 + i * 2) % stops, left: 0 }));
}

/** arrived は、このコマで着いた停留所の番号（着いていなければ null）。 */
export function stepPassengers(passengers: Passenger[], dt: number, arrived: number | null, stops: number) {
  for (const p of passengers) {
    if (p.state === "leaving") {
      p.left -= dt;
      if (p.left <= 0) Object.assign(p, { state: "waiting", stop: (p.stop + 1) % stops });
    } else if (arrived !== null && p.state === "waiting" && p.stop === arrived) {
      Object.assign(p, { state: "riding", stop: (arrived + 2) % stops });
    } else if (arrived !== null && p.state === "riding" && p.stop === arrived) {
      Object.assign(p, { state: "leaving", left: LEAVE_SECONDS });
    }
  }
}
