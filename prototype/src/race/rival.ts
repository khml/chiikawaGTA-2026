// 相手の車の操作。人と同じ走りの計算へ入れる値だけを作り、相手だけの速さの抜け道は持たない。
import { wrap, type Course } from "./course.ts";
import type { Kart, KartInput } from "./drive.ts";

export interface Temper {
  /** 道の中心からの走る位置。左が正。 */
  lane: number;
  /** 最高速に掛ける割合。 */
  pace: number;
}

export const TEMPERS: Temper[] = [
  { lane: 2.2, pace: 0.95 },
  { lane: -2.2, pace: 0.92 },
  { lane: 0, pace: 0.89 },
];

/** これより離れたら、追いつきと待ちを掛けて、勝負が早く決まらないようにする。 */
const NEAR = 25;
const CATCH_UP = 0.07;

export function rivalInput(kart: Kart, course: Course, temper: Temper, lead = 0): KartInput {
  const { s } = course.locate(kart.x, kart.z);
  const aim = course.at(wrap(s + 5 + kart.speed * 0.35, course.length), temper.lane);
  const want = Math.atan2(aim.x - kart.x, aim.z - kart.z);
  const off = Math.atan2(Math.sin(want - kart.heading), Math.cos(want - kart.heading));
  const band = lead > NEAR ? -CATCH_UP : lead < -NEAR ? CATCH_UP : 0;
  return { steer: Math.max(-1, Math.min(1, off * 2.5)), pace: temper.pace + band };
}
