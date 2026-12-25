// 川の遊びの決まり。海まで時間を競う川下りと、流れてくる物を集める遊び、いちばんの記録。描画に依存しない。
import { boatCircles, type Boat, FLOW } from "./boat.ts";
import type { Drawer } from "./drawer.ts";
import type { Point } from "./movement.ts";
import { type Landing, LANDINGS, nearestOnRiver, onRiver, RIVER } from "./river.ts";
import type { Season } from "./weather.ts";

export type CourseId = "easy" | "fast";
interface Course { name: string; from: string; to: string; reward: number; half: number; offsets: number[]; spacing: number }
/** half は旗の間の広さの半分。offsets は、旗の間の真ん中を、川の真ん中から順にずらす幅。 */
export const COURSES: Record<CourseId, Course> = {
  easy: { name: "のんびり川下り", from: "field", to: "beach", reward: 250, half: 1.8, offsets: [0.7, -0.7], spacing: 27 },
  fast: { name: "いそぎの川下り", from: "mountain", to: "beach", reward: 340, half: 1.25, offsets: [1.5, 0, -1.5, 0], spacing: 19 },
};
/** 旗を通りそこねたときに足す秒数。 */
export const MISS_SECONDS = 3;

const landingOf = (id: string): Landing => LANDINGS.find((landing) => landing.id === id);
const alongOf = (id: string) => nearestOnRiver(landingOf(id).to).along;
/** 川の真ん中から横へ off ずれた点。 */
const beside = (along: number, off: number): Point => {
  const { x, z, heading } = onRiver(along);
  return { x: x + Math.cos(heading) * off, z: z - Math.sin(heading) * off };
};

export interface Gate { along: number; off: number; half: number; middle: Point; poles: [Point, Point] }

export const startOf = (id: CourseId) => landingOf(COURSES[id].from);
export const finishOf = (id: CourseId) => alongOf(COURSES[id].to) - 6;

/** 旗の間の並び。最後の1つが、終わりの旗。 */
export function gatesOf(id: CourseId): Gate[] {
  const { from, half, offsets, spacing } = COURSES[id];
  const first = alongOf(from) + 16;
  const finish = finishOf(id);
  const count = Math.floor((finish - first) / spacing);
  return Array.from({ length: count + 1 }, (_, i) => {
    const last = i === count;
    const [along, off, wide] = last ? [finish, 0, 2.6] : [first + i * spacing, offsets[i % offsets.length], half];
    return { along, off, half: wide, middle: beside(along, off), poles: [beside(along, off + wide), beside(along, off - wide)] };
  });
}

export type RaceEvent = { type: "passed" } | { type: "missed" } | { type: "finished"; seconds: number; missed: number };

/** 時計は、出発点を離れてから動く。乗った直後に、向きを確かめる間を取れる。 */
export class Race {
  id: CourseId;
  gates: Gate[];
  next = 0;
  missed = 0;
  time = 0;
  private from: Point | null = null;

  constructor(id: CourseId) {
    this.id = id;
    this.gates = gatesOf(id);
  }

  get seconds() { return this.time + this.missed * MISS_SECONDS; }

  update(dt: number, boat: Point): RaceEvent | null {
    this.from ??= { x: boat.x, z: boat.z };
    if (this.time || Math.hypot(boat.x - this.from.x, boat.z - this.from.z) > 0.6) this.time += dt;
    const gate = this.gates[this.next];
    if (!gate || nearestOnRiver(boat).along < gate.along) return null;
    const { x, z, heading } = onRiver(gate.along);
    const off = (boat.x - x) * Math.cos(heading) - (boat.z - z) * Math.sin(heading);
    this.next++;
    // 終わりの旗は、どこを通っても終わる
    if (this.next === this.gates.length) return { type: "finished", seconds: this.seconds, missed: this.missed };
    if (Math.abs(off - gate.off) <= gate.half) return { type: "passed" };
    this.missed++;
    return { type: "missed" };
  }
}

export const GATHER_SECONDS = 60;
export const ITEM_YEN = 8;
export const RARE_YEN = 30;
/** 1回にもらえる上限。上手な子でも、ほかの遊びより稼げすぎないようにする。 */
export const GATHER_MOST = 560;
export const DRIFT: Record<Season, [string, string]> = {
  spring: ["いちご", "お花"], summer: ["すいか", "ひまわり"], autumn: ["りんご", "もみじ"], winter: ["みかん", "つばき"],
};
export const RARE = "きらきらの実";
/** 同時に流れる数。kind は、2なら珍しい物。 */
export const SLOTS = [0, 1, 0, 1, 0, 1, 0, 1, 0, 2];
const ITEM_RADIUS = 0.4;
const AHEAD: [near: number, far: number] = [9, 30];
const BEHIND = 14;
const ENDS = [4, RIVER.length - 8];

export interface Item extends Point { along: number; off: number; kind: number }

/** 舟の前へ流れてくる物を、触れて集める。 */
export class Gathering {
  left = GATHER_SECONDS;
  counts = [0, 0, 0];
  items: Item[];
  private random: () => number;

  constructor(boat: Boat, random: () => number = Math.random) {
    this.random = random;
    this.items = SLOTS.map((kind) => ({ kind, ...this.spot(boat) }));
  }

  get total() { return this.counts.reduce((a, b) => a + b, 0); }
  get yen() { return Math.min(GATHER_MOST, (this.counts[0] + this.counts[1]) * ITEM_YEN + this.counts[2] * RARE_YEN); }

  /** 物を置く向き。下りが1、上りが-1。舟の向いているほうだが、先に川が残っていなければ、引き返すほう。 */
  private wayOf(boat: Boat, along: number) {
    const way = Math.cos(boat.heading - onRiver(along).heading) >= 0 ? 1 : -1;
    const end = along + way * AHEAD[1];
    return end < ENDS[0] || end > ENDS[1] ? -way : way;
  }

  private spot(boat: Boat) {
    const { along } = nearestOnRiver(boat);
    const at = along + this.wayOf(boat, along) * (AHEAD[0] + this.random() * (AHEAD[1] - AHEAD[0]));
    const off = (this.random() * 2 - 1) * (nearestOnRiver(onRiver(at)).half - 1.3);
    return { along: at, off, ...beside(at, off) };
  }

  /** 触れた物の kind を返す。時間が来たら left が0になる。 */
  update(dt: number, boat: Boat): number[] {
    this.left = Math.max(0, this.left - dt);
    if (!this.left) return [];
    const { along } = nearestOnRiver(boat);
    const way = this.wayOf(boat, along);
    const hull = boatCircles(boat);
    const caught: number[] = [];
    for (const item of this.items) {
      item.along = Math.min(ENDS[1], item.along + FLOW * dt);
      Object.assign(item, beside(item.along, item.off));
      const touched = hull.some((c) => Math.hypot(c.x - item.x, c.z - item.z) < c.r + ITEM_RADIUS);
      if (touched) {
        caught.push(item.kind);
        this.counts[item.kind]++;
      }
      if (touched || (along - item.along) * way > BEHIND || Math.abs(along - item.along) > AHEAD[1] + BEHIND) Object.assign(item, this.spot(boat));
    }
    return caught;
  }
}

export interface RiverRecords { times: Record<CourseId, number>; most: number }
const positive = (value: unknown, limit: number) => (typeof value === "number" && value > 0 && value < limit ? value : 0);

/** 壊れた記録は、まだ記録がないものとして読む。 */
export const readRiverRecords = (saved: any): RiverRecords => ({
  times: { easy: positive(saved?.times?.easy, 3600), fast: positive(saved?.times?.fast, 3600) },
  most: Math.floor(positive(saved?.most, 1000)),
});

export class RiverBook {
  drawer: Drawer;
  records: RiverRecords;

  constructor(drawer: Drawer) {
    this.drawer = drawer;
    this.records = readRiverRecords(drawer.read());
  }

  /** 新しいいちばんなら true。 */
  timed(id: CourseId, seconds: number) {
    const best = this.records.times[id];
    if (best && seconds >= best) return false;
    this.records.times[id] = seconds;
    this.drawer.write(this.records);
    return true;
  }

  /** 新しいいちばんなら true。 */
  gathered(total: number) {
    if (total <= this.records.most) return false;
    this.records.most = total;
    this.drawer.write(this.records);
    return true;
  }
}
