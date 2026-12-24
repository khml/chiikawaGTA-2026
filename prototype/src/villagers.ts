// 描画に依存しない、町の住人の動き。決まった散歩道を回るので、道路は渡らない。
import { pointOn as pointAlong } from "./layout.ts";
import type { Bounds, Circle, Obstacle, Point } from "./movement.ts";
import { resolvePosition, turnToward } from "./movement.ts";
import type { CarOwner, Push } from "./shove.ts";
import { poseOf } from "./shove.ts";
import type { Pose } from "./vehicle.ts";
import { carCircles, forwardOf } from "./vehicle.ts";
import type { Voice } from "./voices.ts";

type Car = Pose & { speed?: number; push?: Push };
/** 散歩道。点の列と、始点から各点までの長さ。 */
interface Circuit { points: Point[]; lengths: number[]; length: number }
/** エリアに書く、居場所のある住人。thing は、持ち場に置く物。 */
export interface Resident extends Point {
  who: string; face: number;
  lift?: number; reach?: number; hop?: number;
  thing?: Point & Record<string, any>;
}
interface PopulatedArea { residents?: Resident[]; villagers?: number; side?: string }
/** 演奏会の客になった住人の、席と帰り道。 */
interface Audience {
  seat: Point; front: boolean; face: Point; walls: Obstacle[]; bounds: Bounds;
  trail: Point[]; leaving?: boolean; clock?: number;
}
/** 歩く住人は circuit、distance、way、waiting を、持ち場の住人は who、post、lift、reach、hop、hailed を持つ。 */
export interface Villager extends Pose {
  moving: boolean; talking: boolean; talks: number; greeting: number; height: number;
  circuit?: Circuit; distance?: number; way?: number; waiting?: number;
  who?: string; post?: { face: number }; lift?: number; reach?: number; hop?: number; hailed?: boolean;
  /** 持ち場の住人が予定で動くときの欄。strolling は歩いている間、asleep は姿を見せずに眠る間。 */
  strolling?: boolean; asleep?: boolean; pose?: string; doingLine?: string; pace?: number;
  dodging?: boolean; startled?: number; scared?: boolean; hurry?: boolean;
  friend?: Villager;
  cheer?: { text: string | null; hop?: number; left?: number } | null;
  audience?: Audience;
}

export const VILLAGER_SPEED = 0.55;
export const VILLAGER_RADIUS = 0.36;
export const TALK_DISTANCE = 1.3;
const GREET_DISTANCE = 1.05;
const GREET_SECONDS = 1.8;
const LOOK_AHEAD = 0.3;
const PATIENCE = 1.5;
const DODGE_SECONDS = 0.35;
const DODGE_HEIGHT = 1.45;
const STARTLE_DISTANCE = 7;
const STARTLE_SECONDS = 2.5;
const SCARED_DISTANCE = 11;
export const FLEE_SPEED = 1.8;
// 客席に着いたと見なす近さと、帰り道を覚える間隔
const SEATED = 0.05;
const TRAIL_STEP = 0.3;
const RISE_SPEED = 6;
const FALL_SPEED = 3;
// 居場所の住人が、話せる距離のどれだけ手前から声をかけるか
const HAIL_MARGIN = 1.5;

/** 住人の姿の名前。番号はこの並び順。 */
export const VILLAGER_LOOKS = ["ears", "gourmet", "armor", "cook", "horn", "explorer", "pajama", "bookseller", "plain",
  // 山の持ち場の住人。歩く住人の配り方を変えないよう、後ろに足す
  "innkeeper", "bellkeeper", "hutkeeper", "grower",
  // 水車の里の持ち場の住人
  "miller", "shipwright", "farmer"];

/** エリアの定義に置いた、居場所のある住人を、世界の座標にして返す。 */
export function residentsIn({ residents = [], center = { x: 0, z: 0 } }: { residents?: Resident[]; center?: Point }): Resident[] {
  const move = <T extends Point>(p: T): T => ({ ...p, x: p.x + center.x, z: p.z + center.z });
  return residents.map((r) => ({ ...move(r), thing: r.thing && move(r.thing) }));
}

/**
 * エリアごとの住人の姿の番号。歩く住人、居場所のある住人の順に並ぶ。
 * 歩く住人には、持ち場のない姿を、草原（side を持たないエリア）から順に繰り返し配る。
 * 持ち場のある姿は、同じ子が2か所にいないように、そのエリアの持ち場にだけ出る。
 */
export function villagerLooks(areas: PopulatedArea[]) {
  const posted = areas.map(({ residents = [] }) => residents.map(({ who }) => VILLAGER_LOOKS.indexOf(who)));
  const free = VILLAGER_LOOKS.map((_, i) => i).filter((i) => !posted.flat().includes(i));
  let next = 0;
  const walkers = new Map([...areas].sort((a, b) => Number(Boolean(a.side)) - Number(Boolean(b.side)))
    .map((area) => [area, Array.from({ length: area.villagers - (area.residents?.length ?? 0) }, () => free[next++ % free.length])]));
  return areas.map((area, i) => [...walkers.get(area), ...posted[i]]);
}

// 手足の動きは1人ずつ重い。遠くでは小さくしか見えないので、間を空けて、まとめて進める
const DISTANT_METERS = 22;
const DISTANT_SECONDS = 1 / 20;

/** 住人の手足を、いつ、何秒分動かすか。 */
export class Gait {
  owed = 0;

  /** いま動かす秒数。まだ動かさないなら0。 */
  take(dt: number, distance: number) {
    this.owed += dt;
    if (distance > DISTANT_METERS && this.owed < DISTANT_SECONDS - 1e-6) return 0;
    const { owed } = this;
    this.owed = 0;
    return owed;
  }
}

/** 吹き出しに出す言葉。出さないときは null。voice は姿ごとの専用のせりふ。 */
export function speechOf(
  { dodging, startled, scared, cheer, talking, talks, greeting, remarks, post, doingLine }: Partial<Villager> & { remarks?: string[] },
  index: number, areaLines: string[], voice?: Partial<Voice>, night?: boolean,
): string | null {
  if (dodging) return "わっ！";
  if (startled > 0) return "びっくりした！";
  if (scared) return "こわいよ〜！";
  const own = voice?.lines ?? areaLines;
  const lines = night && voice?.night ? [...own, voice.night] : own;
  if (cheer) return cheer.text;
  // 出かけた先では、していることの一言を先に聞かせる
  if (talking && doingLine && talks % 3 === 1) return doingLine;
  // 天気と季節の一言は、1回おきにはさむ。持ち場の住人は、専用のせりふを一回り聞いてから
  if (talking && remarks && talks % 2 === 0 && (!post || talks > lines.length)) return remarks[(talks / 2 - 1) % remarks.length];
  if (talking) return lines[(index + talks) % lines.length];
  if (greeting <= 0) return null;
  // 歩く住人どうしのあいさつは、天気の話になる
  return remarks && !post ? remarks[index % remarks.length] : (voice?.greeting ?? "やあ！");
}

/** 散歩道を distance だけ進んだ点。何周しても続く。 */
const pointOn = (circuit: Circuit, distance: number): Point =>
  pointAlong(circuit, ((distance % circuit.length) + circuit.length) % circuit.length);

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const headingTo = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

/** 走っている車が、もうすぐ v のいる所を通るか。 */
export function isInPath(v: Point, car: Car) {
  const f = forwardOf(car.heading);
  // 押されて滑る車や、線へ戻る車は、向いている方へは進まない
  const motion = car.push
    ? car.push.motion ?? { x: car.push.vx, z: car.push.vz }
    : { x: f.x * car.speed, z: f.z * car.speed };
  const squared = motion.x ** 2 + motion.z ** 2;
  return carCircles(car).some((c) => {
    const along = squared ? ((v.x - c.x) * motion.x + (v.z - c.z) * motion.z) / squared : 0;
    const t = Math.max(0, Math.min(DODGE_SECONDS, along));
    return between(v, { x: c.x + motion.x * t, z: c.z + motion.z * t }) < c.r + VILLAGER_RADIUS;
  });
}

// 押されたまま止まった車は通り過ぎない。よける相手にすると、下を通す扱いが続いて、車の中に着地する
const halted = (car: Car) => car.push && !car.speed && !car.push.vx && !car.push.vz;

/** position の人がよけるべき車。cars には null が混ざってよい。 */
export const threatsTo = <T extends Car>(position: Point, cars: (T | null)[]) =>
  cars.filter((car) => car && !halted(car) && isInPath(position, car));

/** よけている車の円を外す。残すと、跳んでいる間に足元から押し出される。 */
export const passable = <T extends Obstacle>(circles: T[], threats: Car[]) =>
  circles.filter((o) => !o.owner || !threats.includes(poseOf(o.owner as CarOwner)));

export class Villagers {
  list: Villager[];

  /** count は、residents（居場所のある住人）を含めたエリアの人数。 */
  constructor(circuits: Circuit[], count: number, residents: Resident[] = []) {
    this.list = Array.from({ length: count - residents.length }, (_, i) => {
      const circuit = circuits[i % circuits.length];
      const lap = Math.floor(i / circuits.length);
      const distance = circuit.length * (0.12 + (i % circuits.length) * 0.2 + lap * 0.45);
      const way = lap % 2 ? -1 : 1;
      const villager = { circuit, distance, way, moving: false, talking: false, talks: 0, greeting: 0, waiting: 0, height: 0 } as Villager;
      Object.assign(villager, pointOn(circuit, distance));
      villager.heading = headingTo(villager, pointOn(circuit, distance + way * LOOK_AHEAD));
      return villager;
    });
    this.list.push(...residents.map(({ who, x, z, face, lift = 0, reach = TALK_DISTANCE, hop = DODGE_HEIGHT }) => ({
      who, x, z, lift, reach, hop, heading: face, post: { face },
      moving: false, talking: false, talks: 0, greeting: 0, height: 0, hailed: false,
    })));
  }

  get circles(): Circle[] {
    // 並びは list と同じに保つ。眠っている住人は、大きさを持たない
    return this.list.map(({ x, z, asleep }) => ({ x, z, r: asleep ? 0 : VILLAGER_RADIUS }));
  }

  /** 壊れた物の復帰を待たせる円。持ち場の住人（post を持つ）は立ち去らないので、数えると物が戻らなくなる。 */
  get passingCircles() {
    return this.circles.filter((_, i) => !this.list[i].post);
  }

  /**
   * people は人の円、cars はプレイヤーの車すべての状態。
   * visitor は話しかけられる相手（車に乗っている間は null）。scary は、住人が離れたがる相手の場所。
   */
  update(dt: number, people: Circle[], cars: Car[], visitor: Point | null, scary: Point[] = []) {
    const obstacles = [...people, ...cars.flatMap(carCircles)];
    for (const v of this.list) {
      v.moving = false;
      if (v.startled > 0) v.startled -= dt;
      // 壁のように車を止めると運転の邪魔になるので、跳び上がって下を通す
      v.dodging = cars.some((car) => isInPath(v, car));
      v.height = v.dodging
        ? Math.min(v.hop ?? DODGE_HEIGHT, v.height + RISE_SPEED * dt)
        : Math.max(0, v.height - FALL_SPEED * dt);
      const talking = !v.asleep && Boolean(visitor) && between(v, visitor) < (v.reach ?? TALK_DISTANCE);
      if (talking && !v.talking) v.talks++;
      v.talking = talking;
      // 持ち場の住人は、依頼を渡す相手なので残る
      if (v.audience) {
        this.attend(v, obstacles, dt);
        continue;
      }
      v.scared = !v.post && scary.some((foe) => between(v, foe) < SCARED_DISTANCE);
      // 客席の言葉は演奏会が消すので、持ち場の住人の一言だけ時間で消す
      if (v.post && v.cheer && (v.cheer.left -= dt) <= 0) v.cheer = null;
      if (v.post) this.tend(v, visitor, dt);
      else if (v.scared) this.flee(v, scary, obstacles, dt);
      else if (talking) this.face(v, visitor, dt);
      else if (v.greeting > 0) {
        this.face(v, v.friend, dt);
        v.greeting -= dt;
        if (v.greeting <= 0) v.way *= -1;
      } else this.walk(v, obstacles, dt);
    }
  }

  /**
   * 歩く住人を、近い順に客席へ呼ぶ。face は見る先、walls と bounds はよける物と歩ける範囲。
   * 物をよけて進んだ所を覚え、帰りは逆にたどる。帰り道を改めて探すと、物につかえて戻れないことがある。
   */
  gather(seats: Point[], face: Point, walls: Obstacle[], bounds: Bounds) {
    const gap = (v: Villager) => between(v, face);
    this.list.filter((v) => !v.post).sort((a, b) => gap(a) - gap(b)).slice(0, seats.length).forEach((v, i) => {
      v.audience = { seat: seats[i], front: i < 2, face, walls, bounds, trail: v.audience?.trail ?? [{ x: v.x, z: v.z }] };
      v.greeting = 0;
    });
  }

  /** 客席の住人を喜ばせる。hop は跳ねる高さ。null で落ち着かせる。 */
  cheer(text: string | null, hop?: number) {
    for (const v of this.list.filter((o) => o.audience && !o.audience.leaving)) {
      // 全員が話すと吹き出しが重なって読めないので、舞台の脇の2人だけが話す
      v.cheer = text && { text: v.audience.front ? text : null, hop };
    }
  }

  /** 客席の住人を、散歩へ帰す。 */
  disperse() {
    for (const v of this.list.filter((o) => o.audience)) {
      v.audience.leaving = true;
      v.cheer = null;
    }
  }

  attend(v: Villager, people: Circle[], dt: number) {
    const { seat, face, walls, bounds, trail, leaving } = v.audience;
    const goal = leaving ? trail.at(-1) : seat;
    const away = between(v, goal);
    v.hurry = v.moving = away > SEATED;
    if (v.moving) {
      const step = Math.min(away, FLEE_SPEED * dt) / away;
      const next = { x: v.x + (goal.x - v.x) * step, z: v.z + (goal.z - v.z) * step };
      Object.assign(v, leaving ? next : resolvePosition(this.around(v, next, goal, people), [...walls, ...people], bounds, VILLAGER_RADIUS));
      this.face(v, goal, dt);
      if (!leaving && between(v, trail.at(-1)) > TRAIL_STEP) trail.push({ x: v.x, z: v.z });
    } else if (leaving) {
      trail.pop();
      v.moving = trail.length > 0;
      if (!v.moving) {
        delete v.audience;
        Object.assign(v, pointOn(v.circuit, v.distance), { hurry: false });
      }
    } else {
      this.face(v, face, dt);
      v.audience.clock = (v.audience.clock ?? v.distance) + dt;
      if (v.cheer) v.height = Math.abs(Math.sin(v.audience.clock * 8)) * v.cheer.hop;
    }
  }

  /** 席への途中に立つ人の横へ回る。まっすぐ進むと、屋台の前で遊ぼうとしている人を押し流す。 */
  around(v: Villager, next: Point, goal: Point, people: Circle[]): Point {
    const touches = (p: Point, o: Circle) => between(p, o) < o.r + VILLAGER_RADIUS;
    // 席の上に人がいるときは、回り込んでも着けないので、そばで待つ
    const other = people.find((o) => touches(next, o) && !touches(goal, o));
    if (!other) return next;
    const [dx, dz] = [next.x - v.x, next.z - v.z];
    const side = dx * (other.z - v.z) - dz * (other.x - v.x) > 0 ? 1 : -1;
    return { x: next.x + dz * side, z: next.z - dx * side };
  }

  /** 持ち場の住人は歩かず、近くに来た人へ先に声をかける。 */
  tend(v: Villager, visitor: Point | null, dt: number) {
    v.moving = Boolean(v.strolling) && !v.talking;
    const near = !v.asleep && Boolean(visitor) && between(v, visitor) < v.reach + HAIL_MARGIN;
    if (near && !v.hailed) v.greeting = GREET_SECONDS;
    v.hailed = near;
    v.greeting = near ? v.greeting - dt : 0;
    if (v.talking || v.greeting > 0) this.face(v, visitor, dt);
    else v.heading = turnToward(v.heading, v.post.face, dt * 4);
  }

  /** at の近くで大きな音がしたとき、そばの住人が驚く。 */
  startle(at: Point) {
    for (const v of this.list) if (between(v, at) < STARTLE_DISTANCE) v.startled = STARTLE_SECONDS;
  }

  /** 散歩道の上を、怖い相手からいちばん離れられる方へ走る。道を外れると、道路や木へ入ってしまう。 */
  flee(v: Villager, scary: Point[], obstacles: Circle[], dt: number) {
    Object.assign(v, { greeting: 0, waiting: 0 });
    const room = (p: Point) => Math.min(...scary.map((foe) => between(p, foe)));
    const [way, best] = [1, -1].map((side) => [side, room(pointOn(v.circuit, v.distance + side * LOOK_AHEAD))])
      .sort((a, b) => b[1] - a[1])[0];
    const ahead = pointOn(v.circuit, v.distance + way * LOOK_AHEAD);
    const others = this.circles.filter((_, i) => this.list[i] !== v);
    const blocked = [...obstacles, ...others].some((o) => between(ahead, o) < o.r + VILLAGER_RADIUS && between(ahead, o) < between(v, o));
    if (best <= room(v) || blocked) {
      return this.face(v, scary.reduce((a, b) => (between(v, a) <= between(v, b) ? a : b)), dt);
    }
    Object.assign(v, { moving: true, way, distance: v.distance + way * FLEE_SPEED * dt });
    Object.assign(v, pointOn(v.circuit, v.distance));
    this.face(v, ahead, dt);
  }

  face(v: Villager, target: Point, dt: number) {
    v.heading = turnToward(v.heading, headingTo(v, target), dt * 8);
  }

  walk(v: Villager, obstacles: Circle[], dt: number) {
    const ahead = pointOn(v.circuit, v.distance + v.way * LOOK_AHEAD);
    // 近づく向きだけを止める。離れる向きまで止めると、触れた相手から動けなくなる
    const closing = (o: Point) => between(ahead, o) < between(v, o);
    const friend = this.list.find((o) => o !== v && !o.post && !o.talking && o.greeting <= 0
      && between(ahead, o) < GREET_DISTANCE && closing(o));
    if (friend) {
      for (const [a, b] of [[v, friend], [friend, v]]) Object.assign(a, { greeting: GREET_SECONDS, friend: b, waiting: 0 });
      return;
    }

    const others = this.circles.filter((_, i) => this.list[i] !== v);
    const blocked = [...obstacles, ...others].some((o) => between(ahead, o) < o.r + VILLAGER_RADIUS && closing(o));
    v.waiting = blocked ? v.waiting + dt : 0;
    if (v.waiting > PATIENCE) {
      v.way *= -1;
      v.waiting = 0;
    }
    if (blocked) return;

    v.moving = true;
    v.distance += v.way * VILLAGER_SPEED * dt;
    Object.assign(v, pointOn(v.circuit, v.distance));
    this.face(v, pointOn(v.circuit, v.distance + v.way * LOOK_AHEAD), dt);
  }
}
