// 止まった町の車を代わってもらう、返すの決まりと、車を貸して道の脇で待つ住人の動き。描画は扱わない。
import { pointOn, ROAD_WIDTH } from "./layout.js";
import type { CarDamage } from "./damage.ts";
import type { Bounds, Circle, Obstacle, Point } from "./movement.ts";
import { resolvePosition, turnToward } from "./movement.ts";
import { REST_SPEED, slidingSpeed } from "./shove.ts";
import type { Traffic, TrafficCar } from "./traffic.ts";
import type { CarState, Pose } from "./vehicle.ts";
import { carCircles, leftOf } from "./vehicle.ts";
import type { Villager } from "./villagers.ts";
import { isInPath, TALK_DISTANCE, VILLAGER_RADIUS } from "./villagers.ts";

/** 停めてある車と同じ扱いの車。 */
interface ParkedCar { state: CarState; damage?: CarDamage }
interface RoadArea { distanceToRoad(p: Point): number }
interface Town { area: RoadArea; traffic: Traffic }
interface Offer { town: Town; car: TrafficCar }
/** 町へ戻す車。source は、借りる前の町の車。 */
interface Waiting { town: Town; source: TrafficCar }
type Owner = Villager & { goal: Point };
interface Loan extends Waiting { resident: Owner; away: number; returned: boolean }
/** 貸し借りで、見た目を入れ替える所。 */
interface Hooks { lend?(car: TrafficCar): void; back?(car: TrafficCar): void }
type Seen = (p: Point) => boolean;

// 町の車は人の手前で間を空けて止まるので、停めてある車に乗る距離より広くする
export const ASK_DISTANCE = 1.9;
export const AWAY_DISTANCE = 20;
export const AWAY_SECONDS = 60;
// 町を走る車へ戻すのは、これより離れて見えにくくなってから
export const UNSEEN_DISTANCE = 14;
const LANE_ROOM = 4;
const STOPPED_SPEED = 0.05;
const STEP_ASIDE_SPEED = 1.2;
const THANKS_SECONDS = 3;

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const headingTo = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);
const circleGap = (car: Pose, p: Point) => Math.min(...carCircles(car).map((c) => between(c, p) - c.r));

const stopped = (car: TrafficCar) => car.speed < STOPPED_SPEED && !(car.push && slidingSpeed(car) > REST_SPEED);

/**
 * 住人が待つ場所。車の周りから、車道に出ず物にも埋まらない所を、道の端になる左から順に探す。
 * どこにもなければ車の左脇にする。
 */
export function roadsideSpot(car: Pose, area: RoadArea, walls: Obstacle[], bounds: Bounds): Point {
  const left = leftOf(car.heading);
  const side = Math.atan2(left.x, left.z);
  const spot = (reach: number, turn: number) => ({
    x: car.x + Math.sin(side + turn) * reach, z: car.z + Math.cos(side + turn) * reach,
  });
  for (const reach of [2.2, 2.8, 3.4, 4.2, 5, 5.8, 6.6]) {
    for (const turn of [0, 0.5, -0.5, 1, -1, Math.PI, Math.PI - 0.6, Math.PI + 0.6]) {
      const p = spot(reach, turn);
      const free = resolvePosition(p, walls, bounds, VILLAGER_RADIUS);
      if (area.distanceToRoad(p) > ROAD_WIDTH / 2 + VILLAGER_RADIUS && between(free, p) < 0.01) return p;
    }
  }
  return spot(2.2, 0);
}

function createResident(car: Pose, goal: Point): Owner {
  const left = leftOf(car.heading);
  // 降りた所は車体の外。車の中から歩き出すと、屋根を突き抜けて見える
  const out = between(goal, car) > 0 && (goal.x - car.x) * left.x + (goal.z - car.z) * left.z < 0 ? -1.3 : 1.3;
  const x = car.x + left.x * out;
  const z = car.z + left.z * out;
  return { x, z, goal, heading: headingTo({ x, z }, goal), moving: false, talking: false, talks: 0,
    greeting: THANKS_SECONDS, height: 0, dodging: false };
}

function stepResident(v: Owner, dt: number, car: Point, cars: CarState[], visitor: Point | null) {
  // 町の住人と同じく、走ってくる車は跳んでよける
  v.dodging = cars.some((other) => isInPath(v, other));
  v.height = v.dodging ? Math.min(1.45, v.height + 6 * dt) : Math.max(0, v.height - 3 * dt);
  v.greeting = Math.max(0, v.greeting - dt);
  const rest = between(v, v.goal);
  v.moving = rest > 0.01;
  if (v.moving) {
    const step = Math.min(rest, STEP_ASIDE_SPEED * dt) / rest;
    v.x += (v.goal.x - v.x) * step;
    v.z += (v.goal.z - v.z) * step;
  }
  const talking = Boolean(visitor) && between(v, visitor) < TALK_DISTANCE;
  if (talking && !v.talking) v.talks++;
  v.talking = talking;
  const target = talking ? visitor : v.moving ? v.goal : car;
  v.heading = turnToward(v.heading, headingTo(v, target), dt * 8);
}

/**
 * 町の車を同時に1台まで借りる。借りた車は spare（停めてある車と同じ扱いの車）として cars に加わる。
 * towns は { area, traffic } の並び。hooks の lend(元の町の車) と back(元の町の車) で見た目を入れ替える。
 */
export class Lending {
  cars: ParkedCar[];
  spare: ParkedCar;
  towns: Town[];
  hooks: Hooks;
  loan: Loan | null = null;
  /** 戻す車線の空きを待っている車。 */
  returning: Waiting[] = [];
  seen: Seen = () => false;
  /** 走る乗り物の円。戻し先に選ぶと重なる。 */
  vehicles: Circle[] = [];

  constructor(cars: ParkedCar[], spare: ParkedCar, towns: Town[], hooks: Hooks = {}) {
    this.cars = cars;
    this.spare = spare;
    this.towns = towns;
    this.hooks = hooks;
  }

  /** position のそばで止まっていて、代わってもらえる町の車。なければ null。 */
  offer(position: Point) {
    let best: Offer & { gap: number } | null = null;
    let nearest = ASK_DISTANCE;
    for (const town of this.towns) {
      for (const car of town.traffic.cars) {
        if (!stopped(car) || car.damage.wrecked) continue;
        const gap = circleGap(car, position);
        if (gap < nearest) [best, nearest] = [{ town, car, gap }, gap];
      }
    }
    return best;
  }

  lend({ town, car }: Offer, walls: Obstacle[], bounds: Bounds, player: Point) {
    // 続けて別の車を借りるときだけは、前の車が画面に映っていても、ここから姿を消す。
    // 映る間は借りるボタンを出さないやり方は、遊ぶ人に理由が分からず迷わせるので採らない
    if (this.loan && !this.giveBack(player)) {
      // spare は次の車に使うので、前の車は空きができるまで町のどこにも置かない
      this.returning.push(this.release());
    }
    town.traffic.release(car);
    town.traffic.cars.splice(town.traffic.cars.indexOf(car), 1);
    const { x, z, heading } = car;
    this.spare.state = { x, z, heading, speed: 0, steer: 0 };
    // 傷みは写さずに同じ物を持つ。写すと、貸し借りのたびに傷みが増減したように見える
    this.spare.damage = car.damage;
    this.cars.push(this.spare);
    const resident = createResident(car, roadsideSpot(car, town.area, walls, bounds));
    this.loan = { town, source: car, resident, away: 0, returned: false };
    this.hooks.lend?.(car);
  }

  /** 待っている住人の円。 */
  get circles(): Circle[] {
    if (!this.loan) return [];
    const { x, z } = this.loan.resident;
    return [{ x, z, r: VILLAGER_RADIUS }];
  }

  /** 借りた車を町へ戻す。戻す車線に空きがなければ、借りたままにして false を返す。 */
  giveBack(player: Point) {
    if (!this.place(this.loan, player)) return false;
    this.release();
    return true;
  }

  release(): Waiting {
    const { town, source } = this.loan;
    this.cars.splice(this.cars.indexOf(this.spare), 1);
    this.loan = null;
    return { town, source };
  }

  /** 町の車を、プレイヤーから離れた車線へ戻せたら true。 */
  place({ town: { traffic }, source }: Waiting, player: Point) {
    const circles = [...traffic.cars, ...this.cars.filter((c) => c !== this.spare).map((c) => c.state)].flatMap(carCircles).concat(this.vehicles);
    // Traffic.respawn は傷みを直すので使わない。持ち帰った傷みは、返したあとも残す
    const free = traffic.lanes.filter((lane) => {
      const p = pointOn(lane, lane.length / 2);
      return between(p, player) > UNSEEN_DISTANCE && !this.seen(p) && circles.every((c) => between(p, c) > c.r + LANE_ROOM);
    });
    if (!free.length) return false;
    // 傷みきった車は線の上で止まり続けて後ろが詰まるので、見えない所へ移すここで直す
    if (source.damage.wrecked) source.damage.repair();
    delete source.wreckedFor;
    traffic.putOn(source, free[Math.floor(traffic.random() * free.length)]);
    traffic.cars.push(source);
    this.hooks.back?.(source);
    return true;
  }

  /**
   * player はプレイヤー（車に乗っていれば車）の位置、driving は借りた車を運転中か。
   * visitor は住人に話しかけられる相手（車に乗っている間は null）。
   * seen は、その場所の車が画面に映るか。町の車の片付けと同じく、見えている所では車を消さず、出さない。
   */
  update(dt: number, { player, driving, visitor, seen = () => false, vehicles = [] }: {
    player: Point; driving: boolean; visitor: Point | null; seen?: Seen; vehicles?: Circle[];
  }) {
    this.seen = seen;
    this.vehicles = vehicles;
    this.returning = this.returning.filter((waiting) => !this.place(waiting, player));
    const { loan } = this;
    if (!loan) return;
    const moving = [...this.cars.map((c) => c.state), ...this.towns.flatMap((town) => town.traffic.cars)];
    stepResident(loan.resident, dt, this.spare.state, moving, visitor);
    if (driving) {
      loan.away = 0;
      loan.returned = false;
      return;
    }
    loan.away += dt;
    const distance = between(player, this.spare.state);
    loan.returned ||= loan.away >= AWAY_SECONDS || distance >= AWAY_DISTANCE;
    if (loan.returned && distance >= UNSEEN_DISTANCE && !seen(this.spare.state)) this.giveBack(player);
  }
}
