// 描画に依存しない、町を走る車の動き。左側通行で、決まった線の上を進む。
import { WRECKED_TRAFFIC_CLEAR_SECONDS } from "./tuning.ts";
import { distanceToLine, headingOn, LANE_OFFSET, type Line, pointOn, polyline, ROAD_WIDTH, roadHalfOf } from "./layout.ts";
import { CarDamage } from "./damage.ts";
import type { Bounds, Circle, Obstacle, Point } from "./movement.ts";
import { resolvePosition, turnToward } from "./movement.ts";
import type { Push, PushGoal } from "./shove.ts";
import { slidingSpeed, REST_SPEED } from "./shove.ts";
import type { Approach, Light } from "./signals.ts";
import { lightsAt } from "./signals.ts";
import type { Pose } from "./vehicle.ts";
import { carCircles, CAR_RADIUS, forwardOf, leftOf, ownedCircles } from "./vehicle.ts";

/**
 * 車が走る線。from と to は分かれ目の名前で、曲がり道（turn）には付かない。
 * stop は止まる所から車線の終わりまでの長さ。approach は、信号のある分かれ目へ向かう車線だけが持つ。
 */
export interface Segment extends Line { kind: "lane" | "turn"; from?: string; to?: string; stop?: number; approach?: Approach;
  /**
   * 一緒に渡ると車が触れるか、同じ出口に続けて入る曲がり道。自分も含む。
   * 信号のある分かれ目と、そこへ向かう車線が出ている分かれ目の曲がり道だけが持つ。
   */
  crossedBy?: Set<Segment>;
}
/** エリアの道。layout.ts の networkOf が作る。 */
export interface Network {
  nodes: Record<string, Point>;
  roads: { from: string; to: string; half?: number }[];
  /** 信号のある分かれ目の名前。 */
  signals?: string[];
  roadBetween(from: string, to: string): Point[];
}
interface Rejoin extends Pose { lane: Segment; travelled: number }
/** 前の車が戻るために、後ろの車が空ける場所。stranded は、下がってもらわないと動けない。 */
interface Claim { circles: Circle[]; body: Circle[]; stranded: boolean }
type Seen = (p: Point) => boolean;

export interface TrafficCar extends Pose {
  speed: number;
  /** 進めないでいる秒数。 */
  stuck: number;
  damage: CarDamage;
  /** 今の線と、その先の線。 */
  route: Segment[];
  travelled: number;
  push?: Push;
  yielding?: boolean;
  backing?: boolean;
  /** 大破してからの秒数。 */
  wreckedFor?: number;
  jolted?: boolean;
}

export const TRAFFIC_SPEED = 3.4;
const ACCELERATION = 2.5;
const BRAKE = 7;
const TURN_START = 3.2;
// 停止線ちょうどに止まる車が、計算の誤差で越えた扱いにならないための余白
const PAST_LINE = 0.02;
// 交差点を待つ車の鼻先が、曲がってくる車に触れない距離。道が広いほど曲がりが外へふくらむので、道幅に比例させる。
// 短くすると、曲がる車と待つ車が向き合ったまま動けなくなる
const STOP_BEFORE_TURN = ROAD_WIDTH * 0.6;
// 信号の停止線で待つ車の中心から、分かれ目の中心まで。横断歩道の手前に収まる。
// 脇道は、曲がってくる車と、大通りの幅を避けるために遠い
const SIGNAL_STOP = { main: 8.4, side: 9.2 };
// 出る先がこれだけ空いていないと、入った車の後ろが大通りの中に残る
const EXIT_ROOM = 5.5;
// これより分かれ目の中心に近いバスは、まだ渡っている途中
const BUS_CROSSING = 6.5;
const RESERVE_DISTANCE = 5;
const FRONT = 1.4;
const GAP = 0.5;
const LOOK_AHEAD = 3.4;
const PROBE_RADIUS = 0.75;
// 信号待ちの列とみなす、先頭の車と停止線の間、車とバスが1台ごとに使う長さ
const LINE_REACH = 0.2;
const CAR_SPACE = 4.2;
const BUS_SPACE = 6.5;
// 一緒に渡る車どうしの、車体のすき間。前方の探りが隣の車に触れない広さ
const CROSSING_GAP = 0.4;
const STUCK_SECONDS = 12;
const RESPAWN_DISTANCE = 14;
const RECOVER_AFTER = 1.5;
const RECOVER_SPEED = 2;
// 戻る先がふさがっているときに、毎コマ全部の線を探し直さないための間隔
const RETRY_SECONDS = 0.5;
// 線の中心から道の脇の停め場所までの距離。後ろの車の前方の探り（PROBE_RADIUS）に触れない
// 道筋を点で調べるので、点の間をすり抜けないための余白
const PROBE_SLACK = 0.05;
const SHOULDER = 1.7;
// 停める所は、走っていた所から近い順に線に沿って探す
const SHOULDER_SHIFTS = [0, -1.5, 1.5, -3, 3, -4.5, 4.5, -6, 6, -8, 8, -10, 10];
// 壁や車に囲まれて脇へまっすぐ行けないままこの時間が過ぎたら、途中を抜けてでも道を空ける
const FORCE_AFTER = 8;
// これより遠くの脇は「寄る」にならない
const SHOULDER_REACH = 12;
const YIELD_SPEED = 1;
// 戻れない車が動き出すには、行き先だけでなく車体の周りも空いている必要がある
const YIELD_ROOM = 1.5;
// 下がり始めと同じ距離でやめると、その境で小刻みに下がり直す
const YIELD_SLACK = 0.5;
const YIELD_OVERLAP = 0.15;
// 戻った車がすぐ走り出して向きがそろうよう、一番近い点より少し先をねらう
const REJOIN_AHEAD = 1.5;

/** 車線の作り方。offsetAt は道の中心の点ごとの左へのずれ、early と late は始まりと終わりで曲がり道へ余分にゆずる長さ。 */
interface LaneShape { offsetAt?: (p: Point) => number; early?: number; late?: number }

/** 道の真ん中の線 points から作る、左側の車線。分かれ目の手前で終わり、その先は曲がり道につなぐ。 */
export function laneAlong(points: Point[], { offsetAt = () => LANE_OFFSET, early = 0, late = 0 }: LaneShape = {}) {
  const road = polyline(points);
  const from = TURN_START + early;
  const span = road.length - from - TURN_START - late;
  const steps = Math.ceil(span / 0.4);
  return polyline(Array.from({ length: steps + 1 }, (_, i) => {
    const distance = from + (span * i) / steps;
    const p = pointOn(road, distance);
    const left = leftOf(headingOn(road, distance));
    const offset = offsetAt(p);
    return { x: p.x + left.x * offset, z: p.z + left.z * offset };
  }), { kind: "lane" as const });
}

const laneSegment = (network: Network, from: string, to: string): Segment =>
  ({ ...laneAlong(network.roadBetween(from, to)), from, to, ...stopFor(network, from, to) });

function stopFor({ roads, signals = [] }: Network, from: string, to: string): Pick<Segment, "stop" | "approach"> {
  if (!signals.includes(to)) return { stop: STOP_BEFORE_TURN };
  const road = roads.find((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from));
  const approach = roadHalfOf(road) > ROAD_WIDTH / 2 ? "main" : "side";
  return { approach, stop: SIGNAL_STOP[approach] - TURN_START };
}

export function turnSegment(before: Segment, after: Segment): Segment {
  const a = before.points.at(-1);
  const b = after.points[0];
  // 前後の車線の向きに引いた曲線にすると、道がどの角度で交わっても入口と出口がなめらかにつながる
  const reach = Math.hypot(b.x - a.x, b.z - a.z) * 0.4;
  const f = forwardOf(headingOn(before, before.length));
  const g = forwardOf(headingOn(after, 0));
  const p = { x: a.x + f.x * reach, z: a.z + f.z * reach };
  const q = { x: b.x - g.x * reach, z: b.z - g.z * reach };
  const points = Array.from({ length: 17 }, (_, k) => {
    const t = k / 16;
    const mix = (u: "x" | "z") => (1 - t) ** 3 * a[u] + 3 * t * (1 - t) ** 2 * p[u] + 3 * t * t * (1 - t) * q[u] + t ** 3 * b[u];
    return { x: mix("x"), z: mix("z") };
  });
  return polyline(points, { kind: "turn" });
}

/** before から turn を通って after へ出る。 */
interface Way { before: Segment; turn: Segment; after: Segment }

/** 同じ分かれ目を、2つの道筋で一緒に渡れないか。 */
function meets({ before, turn, after }: Way, other: Way) {
  // 信号のある所で1台ずつしか渡さないと、青の間に大通りの車がさばけず、列が次の青まで残る
  if (!before.approach || after === other.after) return true;
  return before !== other.before && turn.points.some((p) => distanceToLine(p, other.turn.points) < CAR_RADIUS * 2 + CROSSING_GAP);
}

/** 車が次に通る、または通っている曲がり道。 */
const turnOf = (car: TrafficCar) => car.route.find((segment) => segment.kind === "turn");

function pointAhead(car: TrafficCar, distance: number): Point {
  let rest = car.travelled + distance;
  for (const segment of car.route) {
    if (rest <= segment.length) return pointOn(segment, rest);
    rest -= segment.length;
  }
  return pointOn(car.route.at(-1), car.route.at(-1).length);
}

/** 同じ町を再現できるよう、種から決まる乱数。 */
function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** 走る車が、前の空きを探るたびに町じゅうの物で調べる。距離を測るのは、縦にも横にも近い物だけにする。 */
const farFrom = (p: Point, circles: Circle[], margin: number) => circles.every((c) => {
  const reach = c.r + margin;
  return Math.abs(c.x - p.x) > reach || Math.abs(c.z - p.z) > reach || Math.hypot(c.x - p.x, c.z - p.z) > reach;
});

export class Traffic {
  neighbours: (id: string) => string[];
  lanes: Segment[];
  /** 車が通りうる道筋のすべて。壊れた車は、ここを塞がない所に停める。 */
  paths: Segment[];
  /** 車線から、その先の車線への曲がり道。 */
  turns: Map<Segment, Map<Segment, Segment>>;
  probes: Point[];
  random: () => number;
  /** 交差点ごとの到着順の行列。先頭の1台だけが入れる。crossedBy のある分かれ目では、互いに触れない車が一緒に入る。 */
  queues: Map<string, TrafficCar[]>;
  nodes: Record<string, Point>;
  /** 信号の時計。町と一緒に止まるように、ここで進める。 */
  time = 0;
  cars: TrafficCar[] = [];
  /** 追いかけっこの間など、しばらく走らせない車。 */
  away: TrafficCar[] = [];
  /** 真の間は、映っていない車から引き上げる。area-view.js が毎コマ決める。 */
  quiet = false;
  /** その場所の車が画面に映るか。 */
  seen: Seen | undefined;

  constructor(network: Network, count: number, seed = 7) {
    this.nodes = network.nodes;
    this.neighbours = (id) => network.roads.flatMap(({ from, to }) => (from === id ? [to] : to === id ? [from] : []));
    this.lanes = Object.keys(network.nodes).flatMap((from) =>
      this.neighbours(from).map((to) => laneSegment(network, from, to)));
    const ways: Way[] = this.lanes.flatMap((before) => this.lanes
      .filter((after) => after.from === before.to && after.to !== before.from)
      .map((after) => ({ before, turn: turnSegment(before, after), after })));
    for (const way of ways) {
      const here = ways.filter(({ before }) => before.to === way.before.to);
      if (here.some(({ before, after }) => before.approach || after.approach)) {
        way.turn.crossedBy = new Set(here.filter((other) => meets(way, other)).map(({ turn }) => turn));
      }
    }
    this.turns = new Map(this.lanes.map((lane) => [lane,
      new Map(ways.filter(({ before }) => before === lane).map(({ turn, after }) => [after, turn]))]));
    this.paths = this.lanes.concat(ways.map(({ turn }) => turn));
    // 道筋の頂点は間が空くので、前方の探りと同じ細かさで点を取り直す
    this.probes = this.paths.flatMap((path) => Array.from({ length: Math.ceil(path.length / 0.3) + 1 },
      (_, i) => pointOn(path, Math.min(path.length, i * 0.3))));
    this.random = seededRandom(seed);
    this.queues = new Map(Object.keys(network.nodes).map((id) => [id, []]));
    const step = this.lanes.length / count;
    for (let k = 0; k < count; k++) {
      const car = { speed: 0, stuck: 0, damage: new CarDamage() } as TrafficCar;
      this.putOn(car, this.lanes[Math.floor(k * step)]);
      this.cars.push(car);
    }
  }

  putOn(car: TrafficCar, lane: Segment) {
    delete car.push;
    delete car.yielding;
    delete car.backing;
    car.route = [lane];
    car.travelled = car.route[0].length / 2;
    car.speed = 0;
    car.stuck = 0;
    this.extend(car);
    this.place(car);
  }

  extend(car: TrafficCar) {
    while (car.route.length < 4) {
      const lane = car.route.at(-1);
      const options = this.neighbours(lane.to).filter((n) => n !== lane.from);
      const to = options[Math.floor(this.random() * options.length)];
      const next = this.lanes.find((l) => l.from === lane.to && l.to === to);
      car.route.push(this.turns.get(lane).get(next), next);
    }
  }

  place(car: TrafficCar) {
    const here = pointAhead(car, 0);
    const ahead = pointAhead(car, 0.3);
    car.x = here.x;
    car.z = here.z;
    car.heading = Math.atan2(ahead.x - here.x, ahead.z - here.z);
  }

  get circles() {
    return this.cars.flatMap((car) => ownedCircles(carCircles(car), "trafficCar", car));
  }

  release(car: TrafficCar) {
    for (const [id, queue] of this.queues) this.queues.set(id, queue.filter((c) => c !== car));
  }

  /** 通り終えた分かれ目の行列から抜ける。信号では先頭でない車も通るので、先頭だけを外すと、通った車が残って全体が止まる。 */
  leave(car: TrafficCar, node: string) {
    const queue = this.queues.get(node);
    const at = queue.indexOf(car);
    if (at >= 0) queue.splice(at, 1);
  }

  /** 前方の空きから、安全に止まれる距離を求める。 */
  clearDistance(car: TrafficCar, circles: Circle[]) {
    let clear = Infinity;
    for (let d = FRONT; d <= FRONT + LOOK_AHEAD && clear === Infinity; d += 0.3) {
      if (!farFrom(pointAhead(car, d), circles, PROBE_RADIUS)) clear = Math.max(0, d - FRONT - GAP);
    }
    const [segment] = car.route;
    if (segment.kind !== "lane") return clear;

    // 早い者勝ちで空きを取らせると、後ろの車が前の車より先に権利を得て、両方動けなくなる
    const toStop = segment.length - segment.stop - car.travelled;
    const queue = this.queues.get(segment.to);
    if (toStop < RESERVE_DISTANCE && !queue.includes(car)) queue.push(car);
    const mayEnter = turnOf(car).crossedBy ? this.mayCross(car, toStop, queue, circles) : queue[0] === car;
    return mayEnter ? clear : Math.min(clear, Math.max(0, toStop));
  }

  /** その車線から見える信号の色。信号のない分かれ目へ向かう車線は、いつも青。 */
  lightFor({ approach }: Segment): Light {
    return approach ? lightsAt(this.time)[approach] : "green";
  }

  /** 信号待ちの列に並んでいるか。停止線までに、列では埋まらない空きがあれば、ほかの物にふさがれている。 */
  waitsForLight(car: TrafficCar, obstacles: Circle[]) {
    const [lane] = car.route;
    if (this.lightFor(lane) === "green") return false;
    const toStop = lane.length - lane.stop - car.travelled;
    const cars = this.cars.filter((c) => c.route[0] === lane && c.travelled > car.travelled).length;
    const bus = obstacles.some((o) => o.kind === "bus" && Math.hypot(o.x - car.x, o.z - car.z) < toStop);
    return toStop < LINE_REACH + cars * CAR_SPACE + (bus ? BUS_SPACE : 0);
  }

  /** 信号か、信号待ちの列が届く分かれ目へ、止まる所を越えて入ってよいか。 */
  mayCross(car: TrafficCar, toStop: number, queue: TrafficCar[], circles: Circle[]) {
    // 越えたあとに止めると、横から来る車の前をふさぐ
    if (toStop < -PAST_LINE) return true;
    if (!queue.includes(car) || !this.isOpenTo(car)) return false;
    const [lane] = car.route;
    const node = lane.to;
    const { x, z } = this.nodes[node];
    if (lane.approach && circles.some((c) => c.kind === "bus" && Math.hypot(c.x - x, c.z - z) < BUS_CROSSING)) return false;
    if (!this.hasRoomAfter(car, circles)) return false;
    const goesFirst = (c: TrafficCar, i: number) => this.isCrossing(c, node)
      // 赤の車、出る先が空かない車、前の車の後ろにいる車が先に並んでいても、進める車は待たせない
      || (i < queue.indexOf(car) && this.isOpenTo(c) && this.hasRoomAfter(c, circles)
        && !queue.slice(0, i).some((ahead) => ahead.route[0] === c.route[0]));
    const { crossedBy } = turnOf(car);
    return queue.every((c, i) => c === car || !crossedBy.has(turnOf(c)) || !goesFirst(c, i));
  }

  /** 車から見て信号が進めか。黄は、もう止まりきれない車だけが進む。 */
  isOpenTo(car: TrafficCar) {
    const [lane] = car.route;
    const light = this.lightFor(lane);
    const toStop = lane.length - lane.stop - car.travelled;
    return light === "green" || (light === "yellow" && toStop < car.speed ** 2 / (2 * BRAKE));
  }

  isCrossing(car: TrafficCar, node: string) {
    const [segment] = car.route;
    return segment.to !== node || segment.length - segment.stop - car.travelled < -PAST_LINE;
  }

  /** 曲がった先の車線の入口に、車1台が収まる空きがあるか。信号と関わりのない車線は、列が延びないので調べない。 */
  hasRoomAfter(car: TrafficCar, circles: Circle[]) {
    const [lane, , exit] = car.route;
    if (!lane.approach && !exit.approach) return true;
    for (let d = 0; d <= EXIT_ROOM; d += PROBE_RADIUS) {
      if (!farFrom(pointOn(exit, d), circles, 0)) return false;
    }
    return true;
  }

  /** lane の上で、押された車が戻る場所。分かれ目の中へ戻すと、順番を持つ車と向き合って動けなくなる。 */
  rejoinPoint(car: Point, lane: Segment): Rejoin {
    const gaps = lane.points.map((p) => Math.hypot(p.x - car.x, p.z - car.z));
    const nearest = lane.lengths[gaps.indexOf(Math.min(...gaps))];
    const travelled = Math.max(0, Math.min(nearest + REJOIN_AHEAD, lane.length - lane.stop - 0.5));
    return { lane, travelled, ...pointOn(lane, travelled), heading: headingOn(lane, travelled) };
  }

  /** from から goal まで、まっすぐ動いて壁や他の車に当たらないか。 */
  canReach(from: Pose, goal: Pose, walls: Obstacle[], bounds: Bounds, circles: Circle[]) {
    // すでに触れている相手から離れる動きまで止めると、後ろに詰まった車と向き合ったまま動けなくなる
    const starts = carCircles(from);
    const near = circles.map((o) => Math.min(...starts.map((c) => Math.hypot(o.x - c.x, o.z - c.z))));
    const length = Math.hypot(goal.x - from.x, goal.z - from.z);
    const steps = Math.ceil(length / 0.25);
    return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) => carCircles({
      x: from.x + (goal.x - from.x) * t, z: from.z + (goal.z - from.z) * t,
      heading: turnToward(from.heading, goal.heading, t),
    }).every((c) => {
      const free = resolvePosition(c, walls, bounds, CAR_RADIUS);
      // 壁に触れて止まった車が、歩き出しの分でふさがっていると判断しないようにする
      return Math.hypot(free.x - c.x, free.z - c.z) < (t * length < 0.5 ? 0.3 : 0.05)
        && circles.every((o, i) => Math.hypot(o.x - c.x, o.z - c.z) > Math.min(o.r + CAR_RADIUS, near[i] - 0.01));
    }));
  }

  /** 傷みきった車が停められる、どの線の通行も塞がない道の脇。近い順に並ぶ。 */
  shoulders(car: TrafficCar): Pose[] {
    const along = this.lanes.map((lane) => this.rejoinPoint(car, lane));
    return SHOULDER_SHIFTS.flatMap((shift) => along.flatMap(({ lane, travelled }) => {
      const at = travelled + shift;
      if (at < 1.5 || at > lane.length - lane.stop - 0.5) return [];
      const heading = headingOn(lane, at);
      const left = leftOf(heading);
      const p = pointOn(lane, at);
      const goal = { x: p.x + left.x * SHOULDER, z: p.z + left.z * SHOULDER, heading };
      return Math.hypot(goal.x - car.x, goal.z - car.z) < SHOULDER_REACH && this.clearsPaths(goal) ? [goal] : [];
    })).sort((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z));
  }

  /**
   * 傷みきった車が次に向かう先。まっすぐ行ける脇、いったん下がる中継点（via）の順に探す。
   * forced のときは、停める場所が空いていれば、途中は調べない。
   */
  shoulderFor(car: TrafficCar, walls: Obstacle[], bounds: Bounds, circles: Circle[], forced: boolean): PushGoal | undefined {
    const spots = this.shoulders(car);
    const reach = (from: Pose, goal: Pose) => this.canReach(from, goal, walls, bounds, circles);
    const direct = spots.find((goal) => reach(car, goal));
    if (direct) return direct;
    // 中継点との行き来を繰り返すことがあるので、forced では中継点より先に決める
    const spot = forced && spots.find((goal) => carCircles(goal).every((c) => {
      const free = resolvePosition(c, walls, bounds, CAR_RADIUS);
      return Math.hypot(free.x - c.x, free.z - c.z) < 0.05 && farFrom(c, circles, CAR_RADIUS);
    }));
    if (spot) return { ...spot, forced: true };
    for (const distance of [1, 2, 3]) {
      for (let k = 0; k < 8; k++) {
        const angle = car.heading + Math.PI + (k * Math.PI) / 4;
        const via = { x: car.x + Math.sin(angle) * distance, z: car.z + Math.cos(angle) * distance,
          heading: car.heading, via: true };
        if (reach(car, via) && spots.some((goal) => reach(via, goal))) return via;
      }
    }
  }

  /** 直進する車も曲がる車も、pose の車の横を通れるか。 */
  clearsPaths(pose: Pose) {
    const body = carCircles(pose);
    return this.probes.every((p) => farFrom(p, body, PROBE_RADIUS + PROBE_SLACK));
  }

  /** 毎コマ全部の道筋と比べ直さないように、動いていない間の結果を覚えておく。 */
  isAside(car: TrafficCar) {
    const { x, z, heading } = car;
    const last = car.push.checked;
    if (!last || last.x !== x || last.z !== z || last.heading !== heading) {
      car.push.checked = { x, z, heading, aside: this.clearsPaths(car) };
    }
    return car.push.checked.aside;
  }

  /**
   * 走っていた線を先に試し、ふさがっていれば、向きの近い線を近い順に試す。
   * どこへも直接は戻れないときは、戻れるようになる所まで下がる中継点（via）を返す。
   */
  goalFor(car: TrafficCar, walls: Obstacle[], bounds: Bounds, circles: Circle[]): PushGoal | undefined {
    const isClear = (from: Pose, goal: Pose) => this.canReach(from, goal, walls, bounds, circles);
    const directFrom = (from: Pose) => {
      const original = car.route.find((segment) => segment.kind === "lane");
      const first = this.rejoinPoint(from, original);
      if (isClear(from, first)) return first;
      return this.lanes.map((lane) => this.rejoinPoint(from, lane))
        .filter((goal) => Math.cos(goal.heading - from.heading) > 0)
        .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))
        .slice(0, 4).find((goal) => isClear(from, goal));
    };
    // 毎コマ選び直すと、2つの線の間を行き来して着かないことがある
    if (car.push.goal && isClear(car, car.push.goal)) return car.push.goal;
    const direct = directFrom(car);
    if (direct) return direct;
    for (const distance of [1, 2, 3]) {
      for (let k = 0; k < 8; k++) {
        const angle = car.heading + Math.PI + (k * Math.PI) / 4;
        const via = { x: car.x + Math.sin(angle) * distance, z: car.z + Math.cos(angle) * distance,
          heading: car.heading, via: true };
        if (isClear(car, via) && directFrom(via)) return via;
      }
    }
  }

  rejoin(car: TrafficCar, { lane, travelled }: PushGoal) {
    const at = car.route.indexOf(lane);
    car.route = at < 0 ? [lane] : car.route.slice(at);
    car.travelled = travelled;
    delete car.push;
    // 押される前に道を譲っていた印が残ると、戻ったあとも動かないことがある
    delete car.yielding;
    delete car.backing;
    this.extend(car);
    this.place(car);
    // 後ろの車が順番を持ったままだと、前に戻った車が分かれ目へ入れず、両方動けなくなる
    const queue = this.queues.get(lane.to);
    const behind = queue.findIndex((c) => c.route[0] === lane && c.travelled < travelled);
    if (behind >= 0) queue.splice(behind, 0, car);
    // 順番を取る距離の中へ戻るなら、ここで並ぶ。次のコマに任せると、後ろの車が先に並ぶことがある
    else if (lane.length - lane.stop - travelled < RESERVE_DISTANCE) queue.push(car);
  }

  /**
   * 同じ線の先へ戻ろうとしている車の行き先。後ろの車はその手前を空ける。
   * 傷みきった車は戻らないので、脇へ寄れずに道に残っている車の周りを空ける。
   */
  returning(car: TrafficCar): Claim[] {
    const [segment] = car.route;
    // 前の車が下がれるように、後ろの車も順に場所を空ける
    const backingAhead = this.cars.filter((c) => c !== car && c.yielding && !c.push && c.route[0] === segment
      && c.travelled > car.travelled).map((c) => ({ circles: [], body: carCircles(c), stranded: true }));
    return backingAhead.concat(this.cars.filter((c) => c !== car && c.push).flatMap((pushed) => {
      // 傷みきった車は線へ戻らない。道に残っている間だけ、後ろの車に下がって場所を空けてもらう
      if (pushed.damage.wrecked) {
        // 寄れないまま長く経ったら、下がったまま待ち続けないようにあきらめる
        const gaveUp = pushed.push.still >= FORCE_AFTER * 2;
        return pushed.push.goal || gaveUp || pushed.push.still < RECOVER_AFTER || this.isAside(pushed)
          ? [] : [{ circles: [], body: carCircles(pushed), stranded: true }];
      }
      const lane = pushed.route.find((s) => s.kind === "lane");
      if (lane !== segment) return [];
      const goal = pushed.push.goal && !pushed.push.goal.via ? pushed.push.goal : this.rejoinPoint(pushed, lane);
      // 追い越した車まで止めると、戻る車の目の前で向き合う
      if (goal.travelled <= car.travelled) return [];
      const stranded = !pushed.push.goal && pushed.push.still >= RECOVER_AFTER;
      return [{ circles: carCircles(goal), body: carCircles(pushed), stranded }];
    }));
  }

  /**
   * 戻れない車の行き先をふさいでいる後ろの車は、線に沿って下がり、相手が戻るまで待つ。
   * 進めない車どうしがプレイヤーのそばで向き合うと、作り直しもされず、ずっと止まったままになる。
   * 傷みきった車が道の脇へ寄れないときも、同じように下がって場所を作る。
   * obstacles は停めた車や人の円、cars はほかの町の車の円。
   */
  yieldTo(car: TrafficCar, dt: number, returning: Claim[], obstacles: Circle[], cars: Circle[]) {
    if (!returning.length) {
      delete car.yielding;
      delete car.backing;
      return false;
    }
    const room = car.backing ? YIELD_ROOM + YIELD_SLACK : YIELD_ROOM;
    car.backing = returning.some(({ circles, body, stranded }) => stranded && carCircles(car)
      .some((c) => !farFrom(c, circles, CAR_RADIUS) || !farFrom(c, body, CAR_RADIUS + room)));
    car.yielding ||= car.backing;
    if (!car.yielding) return false;
    car.speed = 0;
    car.stuck = 0;
    if (!car.backing || car.travelled <= 0) return true;
    const back = { ...car, travelled: Math.max(0, car.travelled - YIELD_SPEED * dt) };
    this.place(back);
    // すでに触れている相手は、それより近づかなければよい
    const here = carCircles(car);
    const keeps = (circles: Circle[], margin: number) => circles.every((o) => {
      const near = Math.min(...here.map((c) => Math.hypot(o.x - c.x, o.z - c.z)));
      return carCircles(back).every((c) => Math.hypot(o.x - c.x, o.z - c.z) > Math.min(o.r + margin, near) - 0.001);
    });
    // 町の車どうしは少しの重なりを許す。道が広いと押された車の脇へ鼻先が入り、許さないと下がれなくなる
    if (keeps(obstacles, CAR_RADIUS) && keeps(cars, CAR_RADIUS - YIELD_OVERLAP)) Object.assign(car, back);
    return true;
  }

  /** 押された車を、止まって少し待ってから線へ戻す。 */
  recover(car: TrafficCar, dt: number, walls: Obstacle[], bounds: Bounds, circles: Circle[], player: Point) {
    // 毎コマ外すと、戻る前に並び直した順番まで失う
    if (!car.push.released) {
      this.release(car);
      car.push.released = true;
    }
    car.speed = 0;
    delete car.push.motion;
    if (slidingSpeed(car) > REST_SPEED) return;
    car.push.still += dt;
    if (car.push.still < RECOVER_AFTER) return;
    if (car.damage.wrecked) return this.pullOver(car, dt, walls, bounds, circles);

    car.push.retry = (car.push.retry ?? 0) - dt;
    const goal = car.push.retry > 0 ? null : this.goalFor(car, walls, bounds, circles);
    car.push.goal = goal;
    if (!goal) {
      if (car.push.retry <= 0) car.push.retry = RETRY_SECONDS;
      car.stuck += dt;
      const distance = Math.hypot(car.x - player.x, car.z - player.z);
      if (car.stuck > STUCK_SECONDS && distance > RESPAWN_DISTANCE) this.respawn(car, circles, player);
      return;
    }
    car.stuck = 0;
    if (!this.driveTo(car, dt, goal)) return;
    if (!goal.via) return this.rejoin(car, goal);
    delete car.push.goal;
  }

  /** 傷みきった車を道の脇へ寄せて、そこに停めておく。 */
  pullOver(car: TrafficCar, dt: number, walls: Obstacle[], bounds: Bounds, circles: Circle[]) {
    if (this.isAside(car) && !car.push.goal) return;
    car.push.retry = (car.push.retry ?? 0) - dt;
    if (!car.push.goal && car.push.retry <= 0) {
      car.push.goal = this.shoulderFor(car, walls, bounds, circles, car.push.still >= FORCE_AFTER);
      car.push.retry = RETRY_SECONDS;
    }
    const { goal } = car.push;
    if (!goal) return;
    // 寄る途中に別の車が来たら、選び直す
    if (!goal.forced && !this.canReach(car, goal, walls, bounds, circles)) return void delete car.push.goal;
    if (!this.driveTo(car, dt, goal)) return;
    // 向きがずれたままだと車の端が道に残るので、着いてから向きを合わせきる
    if (!goal.via) {
      const turn = Math.atan2(Math.sin(goal.heading - car.heading), Math.cos(goal.heading - car.heading));
      if (Math.abs(turn) > 0.01) return void (car.heading += Math.sign(turn) * Math.min(Math.abs(turn), RECOVER_SPEED * dt));
      car.heading = goal.heading;
    }
    delete car.push.goal;
  }

  /** goal へまっすぐ1コマ分進む。着いたら true。 */
  driveTo(car: TrafficCar, dt: number, goal: Pose) {
    const dx = goal.x - car.x;
    const dz = goal.z - car.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= RECOVER_SPEED * dt) {
      Object.assign(car, { x: goal.x, z: goal.z });
      return true;
    }
    // 戻る車は向いている方へ進むとは限らないので、よける側が先を読めるように進む向きを残す
    car.push.motion = { x: (dx / distance) * RECOVER_SPEED, z: (dz / distance) * RECOVER_SPEED };
    car.x += car.push.motion.x * dt;
    car.z += car.push.motion.z * dt;
    car.heading = turnToward(car.heading, goal.heading, (RECOVER_SPEED * dt) / distance);
    car.speed = RECOVER_SPEED;
    return false;
  }

  /**
   * obstacles は人や、プレイヤーの車など、走る車が避けるべき円。
   * walls と bounds は、押された車が戻るときに通り抜けてはいけない物。
   */
  update(dt: number, obstacles: Circle[], player: Point, walls: Obstacle[] = [], bounds: Bounds = Number.MAX_SAFE_INTEGER,
    seen: Seen = () => false) {
    this.seen = seen;
    this.time += dt;
    this.stepAway(player, obstacles);
    for (const car of this.cars) {
      const others = this.cars.filter((c) => c !== car).flatMap(carCircles);
      if (car.damage.wrecked) {
        car.wreckedFor = (car.wreckedFor ?? 0) + dt;
        const distance = Math.hypot(car.x - player.x, car.z - player.z);
        if (car.wreckedFor >= WRECKED_TRAFFIC_CLEAR_SECONDS && distance > RESPAWN_DISTANCE
          && this.respawn(car, [...obstacles, ...others], player)) continue;
      }
      if (car.push) {
        this.recover(car, dt, walls, bounds, [...obstacles, ...others], player);
        continue;
      }
      const returning = this.returning(car);
      if (this.yieldTo(car, dt, returning, obstacles, others)) continue;
      const clear = this.clearDistance(car, [...obstacles, ...others, ...returning.flatMap((r) => r.circles)]);
      const safe = Math.min(TRAFFIC_SPEED, Math.sqrt(2 * BRAKE * 0.7 * clear));
      car.speed = safe < car.speed
        ? Math.max(safe, car.speed - BRAKE * dt)
        : Math.min(safe, car.speed + ACCELERATION * dt);
      if (clear < 0.02) car.speed = 0;

      car.travelled += car.speed * dt;
      while (car.travelled > car.route[0].length) {
        car.travelled -= car.route[0].length;
        car.route.shift();
        this.extend(car);
      }
      const [segment] = car.route;
      if (segment.kind === "lane" && car.travelled > STOP_BEFORE_TURN) this.leave(car, segment.from);
      this.place(car);

      // 道に車を置き去りにされると後ろが詰まるので、見えにくい所にいるときだけ移す
      // 脇道の赤は作り直しまでの時間より長いので、信号待ちの分は足さない
      if (car.speed >= 0.05) car.stuck = 0;
      else if (!this.waitsForLight(car, obstacles)) car.stuck += dt;
      const distance = Math.hypot(car.x - player.x, car.z - player.z);
      if (car.stuck > STUCK_SECONDS && distance > RESPAWN_DISTANCE) this.respawn(car, [...obstacles, ...others], player);
    }
  }

  /** quiet の間は、映っていない車から順に引き上げ、終わると、映らない道へ1台ずつ戻す。 */
  stepAway(player: Point, circles: Circle[]) {
    if (this.quiet) {
      const leaving = this.cars.filter((car) => !car.push && !this.seen(car) && farFrom(car, [{ x: player.x, z: player.z, r: 0 }], 10));
      leaving.forEach((car) => this.release(car));
      this.cars = this.cars.filter((car) => !leaving.includes(car));
      this.away.push(...leaving);
    } else if (this.away.length) {
      const others = [...circles, ...this.cars.flatMap(carCircles)];
      if (this.respawn(this.away[0], others, player, true)) this.cars.push(this.away.shift());
    }
  }

  /** 画面に映らない車を、傷みのない車として、映らない別の道へ移す。移せたら true。 */
  respawn(car: TrafficCar, circles: Circle[], player: Point, hidden = false) {
    if (!hidden && this.seen(car)) return false;
    const [from] = car.route.filter((segment) => segment.kind === "lane");
    const free = this.lanes.filter((lane) => {
      // 同じ道の上り下りへは戻さない
      if (car.damage.wrecked && [lane.from, lane.to].sort().join() === [from.from, from.to].sort().join()) return false;
      const p = pointOn(lane, lane.length / 2);
      // 停まっている車のいる線へ出すと、後ろで列が伸びる
      const halted = this.cars.some((c) => c !== car && c.speed === 0 && c.route.find((s) => s.kind === "lane") === lane);
      return !halted && !this.seen(p) && farFrom(p, circles, 4)
        && Math.hypot(p.x - player.x, p.z - player.z) > RESPAWN_DISTANCE;
    });
    if (!free.length) return false;
    this.release(car);
    car.damage.repair();
    delete car.wreckedFor;
    this.putOn(car, free[Math.floor(this.random() * free.length)]);
    return true;
  }
}

