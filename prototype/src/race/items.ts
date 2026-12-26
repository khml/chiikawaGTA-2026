// 道の包みと、どんぐり、かさ。取る、持つ、使う、当たるを計算し、描画には出来事で知らせる。
import { wrap, type Course } from "./course.ts";
import type { Kart } from "./drive.ts";

export type Item = "acorn" | "umbrella";
export interface Parcel { s: number; side: number; x: number; z: number; wait: number }
export interface Acorn { owner: number; s: number; side: number; x: number; z: number; life: number }
export interface Items {
  parcels: Parcel[];
  acorns: Acorn[];
  held: (Item | null)[];
  /** かさを開いている残り秒。 */
  shield: number[];
}
export interface ItemEvent { kind: "got" | "threw" | "opened" | "hit" | "blocked"; racer: number }

const ROWS = [0.2, 0.52, 0.8];
const LANES = [-2.6, 0, 2.6];
const REACH = 1.6;
const RETURN = 5;
export const ACORN_SPEED = 26;
const ACORN_LIFE = 3;
export const SLOW_SECONDS = 1.6;
export const SHIELD_SECONDS = 8;

export function createItems(course: Course, count: number): Items {
  const parcels = ROWS.flatMap((part) => LANES.map((side): Parcel => {
    const s = wrap(course.start + part * course.length, course.length);
    const { x, z } = course.at(s, side);
    return { s, side, x, z, wait: 0 };
  }));
  return { parcels, acorns: [], held: Array(count).fill(null), shield: Array(count).fill(0) };
}

/** use は、そのコマで道具を使うと決めた車。karts の slow は、当たった分だけ書き換えて返す。 */
export function stepItems(items: Items, karts: Kart[], use: boolean[], course: Course, dt: number, random: () => number) {
  const events: ItemEvent[] = [];
  const held = [...items.held];
  const shield = items.shield.map((left) => Math.max(0, left - dt));
  const next = karts.map((kart) => ({ ...kart }));
  let acorns = items.acorns.map((acorn) => {
    const s = wrap(acorn.s + ACORN_SPEED * dt, course.length);
    const { x, z } = course.at(s, acorn.side);
    return { ...acorn, s, x, z, life: acorn.life - dt };
  }).filter((acorn) => acorn.life > 0);

  held.forEach((item, i) => {
    if (!use[i] || !item) return;
    held[i] = null;
    if (item === "umbrella") {
      shield[i] = SHIELD_SECONDS;
      events.push({ kind: "opened", racer: i });
      return;
    }
    const at = course.locate(next[i].x, next[i].z);
    const s = wrap(at.s + 1.5, course.length);
    const { x, z } = course.at(s, at.side);
    acorns.push({ owner: i, s, side: at.side, x, z, life: ACORN_LIFE });
    events.push({ kind: "threw", racer: i });
  });

  acorns = acorns.filter((acorn) => {
    const i = next.findIndex((kart, k) => k !== acorn.owner && Math.hypot(kart.x - acorn.x, kart.z - acorn.z) < REACH);
    if (i < 0) return true;
    if (shield[i]) {
      shield[i] = 0;
      events.push({ kind: "blocked", racer: i });
    } else {
      next[i].slow = SLOW_SECONDS;
      next[i].boost = 0;
      events.push({ kind: "hit", racer: i });
    }
    return false;
  });

  const parcels = items.parcels.map((parcel) => {
    if (parcel.wait > 0) return { ...parcel, wait: Math.max(0, parcel.wait - dt) };
    const i = next.findIndex((kart) => Math.hypot(kart.x - parcel.x, kart.z - parcel.z) < REACH);
    if (i < 0) return parcel;
    if (!held[i]) {
      held[i] = random() < 0.6 ? "acorn" : "umbrella";
      events.push({ kind: "got", racer: i });
    }
    return { ...parcel, wait: RETURN };
  });

  return { items: { parcels, acorns, held, shield }, karts: next, events };
}
