// 牧場の動物の動き。描画に依存しない。座標はエリアの中心が原点。
import { BODY_RADIUS, resolvePosition, turnToward } from "../../movement.ts";
import type { Circle, Obstacle, Point, Rect } from "../../movement.ts";

export const ANIMAL_RADIUS = 0.42;
export const ANIMALS = [
  { name: "もこ", tint: "#ffffff" }, { name: "ふわ", tint: "#ffd9e4" },
  { name: "ぽて", tint: "#ffe9b8" }, { name: "まる", tint: "#d6e8ff" },
];
/** これより近づくと寄ってくる。 */
export const NOTICE_DISTANCE = 5;
export const TOUCH_REACH = 1.4;
/** 歩く速さ（0.9）と走る速さ（2.4）の間。これより速い人は、走って来たと見なす。 */
export const RUNNING_SPEED = 1.6;
const STARTLE_DISTANCE = 3.5;
const SHY_SECONDS = 1.2;
const HAPPY_SECONDS = 3;
const EATING_SECONDS = 4;
const PACES = { idle: 0.45, come: 0.8, shy: 1.4, happy: 0, eating: 0 };

export type Mood = keyof typeof PACES;
export interface Animal extends Point {
  heading: number; moving: boolean; mood: Mood;
  /** 歩いた道のり。足の動きに使う。 */
  walked: number;
  /** いまの気分が終わるまで、または次の行き先を決めるまでの秒数。 */
  left: number;
  goal: Point | null;
}
export interface Visitor extends Point { speed: number }

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export class Ranch {
  pen: Rect;
  obstacles: Obstacle[];
  animals: Animal[];
  private picks = 0;

  constructor(pen: Rect, obstacles: Obstacle[] = []) {
    this.pen = pen;
    this.obstacles = obstacles;
    this.animals = [];
    for (let i = 0; i < ANIMALS.length; i++) {
      this.animals.push({ ...this.spot(), heading: i * 1.7, moving: false, mood: "idle", walked: 0, left: 1 + i * 0.8, goal: null });
    }
  }

  /** 柵の中の、物と仲間を避けた次の場所。乱数にしないのは、試験で同じ動きを再現するため。 */
  private spot(): Point {
    const { minX, maxX, minZ, maxZ } = this.pen;
    const i = ++this.picks;
    const p = {
      x: minX + 1 + (maxX - minX - 2) * ((i * 0.754877) % 1),
      z: minZ + 1 + (maxZ - minZ - 2) * ((i * 0.569840) % 1),
    };
    return this.settle(p, [...this.obstacles, ...this.animals.map(({ x, z }) => ({ x, z, r: ANIMAL_RADIUS }))]);
  }

  /** visitor は操作中の子（車や空なら null）。others は、ほかに重なってはいけない仲間や人の円。 */
  update(dt: number, visitor: Visitor | null, others: Circle[] = []) {
    const people = visitor ? [{ x: visitor.x, z: visitor.z, r: BODY_RADIUS }, ...others] : others;
    this.animals.forEach((a) => {
      this.decide(dt, a, visitor);
      const from = { x: a.x, z: a.z };
      const to = this.stepToward(dt, a, visitor);
      const animals = this.animals.filter((b) => b !== a).map(({ x, z }) => ({ x, z, r: ANIMAL_RADIUS }));
      Object.assign(a, this.settle(to, [...this.obstacles, ...people, ...animals]));
      const moved = gap(from, a);
      a.moving = moved > dt * 0.1;
      a.walked += moved;
      if (a.moving) a.heading = turnToward(a.heading, Math.atan2(a.x - from.x, a.z - from.z), dt * 8);
      else if (visitor && a.mood !== "idle") a.heading = turnToward(a.heading, Math.atan2(visitor.x - a.x, visitor.z - a.z), dt * 6);
    });
  }

  private decide(dt: number, a: Animal, visitor: Visitor | null) {
    a.left -= dt;
    const distance = visitor ? gap(a, visitor) : Infinity;
    if (distance < STARTLE_DISTANCE && visitor.speed > RUNNING_SPEED) {
      a.mood = "shy";
      a.left = SHY_SECONDS;
      return;
    }
    if (a.mood !== "idle" && a.mood !== "come" && a.left > 0) return;
    // 走っている人には寄らない。離れたそばから戻ると、追いかけているように見える
    const calm = visitor && visitor.speed <= RUNNING_SPEED;
    a.mood = calm && distance < NOTICE_DISTANCE ? "come" : "idle";
  }

  private stepToward(dt: number, a: Animal, visitor: Visitor | null): Point {
    let goal: Point | null = null;
    if (a.mood === "come") {
      const d = gap(a, visitor);
      // 体が触れる少し手前で止まる
      const stop = BODY_RADIUS + ANIMAL_RADIUS + 0.3;
      if (d > stop) goal = { x: visitor.x + ((a.x - visitor.x) / d) * stop, z: visitor.z + ((a.z - visitor.z) / d) * stop };
    } else if (a.mood === "shy" && visitor) {
      const d = gap(a, visitor) || 1;
      goal = { x: a.x + (a.x - visitor.x) / d, z: a.z + (a.z - visitor.z) / d };
    } else if (a.mood === "idle") {
      if (a.left <= 0) {
        a.goal = this.spot();
        a.left = 6;
      }
      if (a.goal && gap(a, a.goal) < 0.1) a.goal = null;
      goal = a.goal;
    }
    if (!goal) return { x: a.x, z: a.z };
    const d = gap(a, goal);
    const step = Math.min(d, PACES[a.mood] * dt);
    return d ? { x: a.x + ((goal.x - a.x) / d) * step, z: a.z + ((goal.z - a.z) / d) * step } : goal;
  }

  /**
   * 柵の中で、何にも重ならない場所。押し出しは最後に柵の中へ戻すので、隅で人に寄られると重なりが残る。
   * そのときは、いちばん近い空いた所へ移す。
   */
  private settle(p: Point, solid: Obstacle[]): Point {
    const free = (q: Point) => gap(q, resolvePosition(q, solid, [this.pen], ANIMAL_RADIUS)) < 1e-3;
    const pushed = resolvePosition(p, solid, [this.pen], ANIMAL_RADIUS);
    if (free(pushed)) return pushed;
    for (let r = 0.2; r < 4; r += 0.2) {
      for (let i = 0; i < 24; i++) {
        const q = { x: pushed.x + Math.cos((i * Math.PI) / 12) * r, z: pushed.z + Math.sin((i * Math.PI) / 12) * r };
        if (free(q)) return q;
      }
    }
    return pushed;
  }

  /** p から手の届く、いちばん近い動物。離れようとしている間は触れない。 */
  nearest(p: Point) {
    let best: { index: number; gap: number } | null = null;
    this.animals.forEach((a, index) => {
      const distance = gap(a, p);
      if (a.mood === "shy" || distance > TOUCH_REACH || (best && best.gap <= distance - ANIMAL_RADIUS)) return;
      best = { index, gap: distance - ANIMAL_RADIUS };
    });
    return best;
  }

  private react(index: number, mood: "happy" | "eating", seconds: number) {
    const a = this.animals[index];
    if (a.mood === "shy" || a.mood === "happy" || a.mood === "eating") return false;
    a.mood = mood;
    a.left = seconds;
    a.goal = null;
    return true;
  }

  /** なでる。喜んでいる間や食べている間は false。 */
  pet(index: number) {
    return this.react(index, "happy", HAPPY_SECONDS);
  }

  /** 草をあげる。喜んでいる間や食べている間は false。 */
  feed(index: number) {
    return this.react(index, "eating", EATING_SECONDS);
  }
}
