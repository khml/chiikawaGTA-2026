// 描画に依存しない、町の住人の動き。決まった散歩道を回るので、道路は渡らない。
import { pointOn as pointAlong } from "./layout.js";
import { turnToward } from "./movement.js";
import { poseOf } from "./shove.js";
import { carCircles, forwardOf } from "./vehicle.js";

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
const RISE_SPEED = 6;
const FALL_SPEED = 3;
// 居場所の住人が、話せる距離のどれだけ手前から声をかけるか
const HAIL_MARGIN = 1.5;

/** 住人の姿の名前。番号はこの並び順。 */
export const VILLAGER_LOOKS = ["ears", "gourmet", "armor", "cook", "horn", "explorer", "pajama", "bookseller", "plain"];

/** エリアの定義に置いた、居場所のある住人を、世界の座標にして返す。 */
export function residentsIn({ residents = [], center = { x: 0, z: 0 } }) {
  const move = (p) => ({ ...p, x: p.x + center.x, z: p.z + center.z });
  return residents.map((r) => ({ ...move(r), thing: r.thing && move(r.thing) }));
}

/**
 * エリアごとの住人の姿の番号。歩く住人、居場所のある住人の順に並ぶ。
 * 歩く住人には、持ち場のない姿を、草原（side を持たないエリア）から順に繰り返し配る。
 * 持ち場のある姿は、同じ子が2か所にいないように、そのエリアの持ち場にだけ出る。
 */
export function villagerLooks(areas) {
  const posted = areas.map(({ residents = [] }) => residents.map(({ who }) => VILLAGER_LOOKS.indexOf(who)));
  const free = VILLAGER_LOOKS.map((_, i) => i).filter((i) => !posted.flat().includes(i));
  let next = 0;
  const walkers = new Map([...areas].sort((a, b) => Boolean(a.side) - Boolean(b.side))
    .map((area) => [area, Array.from({ length: area.villagers - (area.residents?.length ?? 0) }, () => free[next++ % free.length])]));
  return areas.map((area, i) => [...walkers.get(area), ...posted[i]]);
}

/** 吹き出しに出す言葉。出さないときは null。voice は姿ごとの専用のせりふ。 */
export function speechOf({ dodging, startled, scared, talking, talks, greeting }, index, areaLines, voice, night) {
  if (dodging) return "わっ！";
  if (startled > 0) return "びっくりした！";
  if (scared) return "こわいよ〜！";
  const own = voice?.lines ?? areaLines;
  const lines = night && voice?.night ? [...own, voice.night] : own;
  if (talking) return lines[(index + talks) % lines.length];
  return greeting > 0 ? (voice?.greeting ?? "やあ！") : null;
}

/** 散歩道を distance だけ進んだ点。何周しても続く。 */
const pointOn = (circuit, distance) =>
  pointAlong(circuit, ((distance % circuit.length) + circuit.length) % circuit.length);

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const headingTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

/** 走っている車が、もうすぐ v のいる所を通るか。 */
export function isInPath(v, car) {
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
const halted = (car) => car.push && !car.speed && !car.push.vx && !car.push.vz;

/** position の人がよけるべき車。cars には null が混ざってよい。 */
export const threatsTo = (position, cars) =>
  cars.filter((car) => car && !halted(car) && isInPath(position, car));

/** よけている車の円を外す。残すと、跳んでいる間に足元から押し出される。 */
export const passable = (circles, threats) => circles.filter((o) => !o.owner || !threats.includes(poseOf(o.owner)));

export class Villagers {
  /** count は、residents（居場所のある住人）を含めたエリアの人数。 */
  constructor(circuits, count, residents = []) {
    this.list = Array.from({ length: count - residents.length }, (_, i) => {
      const circuit = circuits[i % circuits.length];
      const lap = Math.floor(i / circuits.length);
      const distance = circuit.length * (0.12 + (i % circuits.length) * 0.2 + lap * 0.45);
      const way = lap % 2 ? -1 : 1;
      const villager = { circuit, distance, way, moving: false, talking: false, talks: 0, greeting: 0, waiting: 0, height: 0 };
      Object.assign(villager, pointOn(circuit, distance));
      villager.heading = headingTo(villager, pointOn(circuit, distance + way * LOOK_AHEAD));
      return villager;
    });
    this.list.push(...residents.map(({ who, x, z, face, lift = 0, reach = TALK_DISTANCE, hop = DODGE_HEIGHT }) => ({
      who, x, z, lift, reach, hop, heading: face, post: { face },
      moving: false, talking: false, talks: 0, greeting: 0, height: 0, hailed: false,
    })));
  }

  get circles() {
    return this.list.map(({ x, z }) => ({ x, z, r: VILLAGER_RADIUS }));
  }

  /** 壊れた物の復帰を待たせる円。持ち場の住人（post を持つ）は立ち去らないので、数えると物が戻らなくなる。 */
  get passingCircles() {
    return this.circles.filter((_, i) => !this.list[i].post);
  }

  /**
   * people は人の円、cars はプレイヤーの車すべての状態。
   * visitor は話しかけられる相手（車に乗っている間は null）。scary は、住人が離れたがる相手の場所。
   */
  update(dt, people, cars, visitor, scary = []) {
    const obstacles = [...people, ...cars.flatMap(carCircles)];
    for (const v of this.list) {
      v.moving = false;
      if (v.startled > 0) v.startled -= dt;
      // 壁のように車を止めると運転の邪魔になるので、跳び上がって下を通す
      v.dodging = cars.some((car) => isInPath(v, car));
      v.height = v.dodging
        ? Math.min(v.hop ?? DODGE_HEIGHT, v.height + RISE_SPEED * dt)
        : Math.max(0, v.height - FALL_SPEED * dt);
      const talking = Boolean(visitor) && between(v, visitor) < (v.reach ?? TALK_DISTANCE);
      if (talking && !v.talking) v.talks++;
      v.talking = talking;
      // 持ち場の住人は、依頼を渡す相手なので残る
      v.scared = !v.post && scary.some((foe) => between(v, foe) < SCARED_DISTANCE);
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

  /** 持ち場の住人は歩かず、近くに来た人へ先に声をかける。 */
  tend(v, visitor, dt) {
    const near = Boolean(visitor) && between(v, visitor) < v.reach + HAIL_MARGIN;
    if (near && !v.hailed) v.greeting = GREET_SECONDS;
    v.hailed = near;
    v.greeting = near ? v.greeting - dt : 0;
    if (v.talking || v.greeting > 0) this.face(v, visitor, dt);
    else v.heading = turnToward(v.heading, v.post.face, dt * 4);
  }

  /** at の近くで大きな音がしたとき、そばの住人が驚く。 */
  startle(at) {
    for (const v of this.list) if (between(v, at) < STARTLE_DISTANCE) v.startled = STARTLE_SECONDS;
  }

  /** 散歩道の上を、怖い相手からいちばん離れられる方へ走る。道を外れると、道路や木へ入ってしまう。 */
  flee(v, scary, obstacles, dt) {
    Object.assign(v, { greeting: 0, waiting: 0 });
    const room = (p) => Math.min(...scary.map((foe) => between(p, foe)));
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

  face(v, target, dt) {
    v.heading = turnToward(v.heading, headingTo(v, target), dt * 8);
  }

  walk(v, obstacles, dt) {
    const ahead = pointOn(v.circuit, v.distance + v.way * LOOK_AHEAD);
    // 近づく向きだけを止める。離れる向きまで止めると、触れた相手から動けなくなる
    const closing = (o) => between(ahead, o) < between(v, o);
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
