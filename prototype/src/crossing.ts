// 描画に依存しない、大通りの交差点の横断歩道と、信号を守って渡る住人。
import { distanceToLine } from "./layout.ts";
import type { Circle, Point } from "./movement.ts";
import { turnToward } from "./movement.ts";
import type { Approach } from "./signals.ts";
import { greenLeft } from "./signals.ts";
import type { Pose } from "./vehicle.ts";
import { threatsTo, VILLAGER_RADIUS } from "./villagers.ts";

/** 分かれ目の中心から横断歩道の中心まで。boulevard は大通りを、side は脇道を横切る。 */
export const CROSSWALK = { boulevard: 5.2, side: 6 };
/** 横断歩道の、車の進む向きの長さ。 */
export const CROSSWALK_DEPTH = 1.6;
/** 分かれ目の中心から停止線まで。町の車の鼻先が手前に収まる所で、traffic.ts の止まる所（車の中心）を変えたら合わせる。 */
export const STOP_LINE: Record<Approach, number> = { main: 6.9, side: 7.7 };

// 歩き出すときに車と空ける幅。停止線で待つ車は、これより離れて止まる
const START_CLEARANCE = 1;
// 車をよけて跳ぶ高さと速さは、町の住人（villagers.ts）にそろえる
const DODGE_HEIGHT = 1.45;
const RISE_SPEED = 6;
const FALL_SPEED = 3;

type Car = Pose & { speed?: number };
/** 歩道の2つの端を行き来する住人。moving の間は道を渡っている。 */
export interface Walker extends Pose {
  ends: [Point, Point];
  /** 渡り始める端の番号。 */
  from: number;
  /** この向きの車が青の間に渡る。 */
  with: Approach;
  pace: number;
  moving: boolean;
  height: number;
  dodging: boolean;
  talking: boolean;
  greeting: number;
}

const headingTo = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

function walker(ends: [Point, Point], approach: Approach, pace: number): Walker {
  return {
    ...ends[0], heading: headingTo(...ends), ends, from: 0, with: approach, pace,
    moving: false, height: 0, dodging: false, talking: false, greeting: 0,
  };
}

/**
 * 脇道が南へまっすぐ出る分かれ目（north）の、南の脇道を渡る子と、西側の大通りを小走りで渡る子。
 * 端は、車道にも柱にもかからない歩道の上。
 */
export function createWalkers({ x, z }: Point): Walker[] {
  const south = z + CROSSWALK.side;
  const west = x - CROSSWALK.boulevard;
  return [
    walker([{ x: x - 3.1, z: south }, { x: x + 3.1, z: south }], "main", 1.2),
    walker([{ x: west, z: z + 5.5 }, { x: west, z: z - 5.5 }], "side", 1.8),
  ];
}

/** 渡りきるのにかかる秒数。 */
export const crossingSeconds = ({ ends: [a, b], pace }: Walker) => Math.hypot(b.x - a.x, b.z - a.z) / pace;

/** 渡っている子の円。町の車はこれをよけて止まる。歩道で待つ子は含めない。 */
export const walkerCircles = (walkers: Walker[]): Circle[] =>
  walkers.filter(({ moving }) => moving).map(({ x, z }) => ({ x, z, r: VILLAGER_RADIUS }));

/**
 * time は信号の時計。vehicles は歩き出す前に調べる車の円で、毎コマ集めないように関数で受け取る。
 * cars は、跳んでよける相手。
 */
export function stepWalkers(walkers: Walker[], dt: number, time: number, vehicles: () => Circle[], cars: Car[] = []) {
  for (const w of walkers) {
    const goal = w.ends[1 - w.from];
    if (!w.moving) {
      // 途中で赤にならないよう、渡りきれる青のときだけ歩き出す
      w.moving = greenLeft(time, w.with) >= crossingSeconds(w)
        && vehicles().every((c) => distanceToLine(c, w.ends) - c.r > START_CLEARANCE);
    }
    w.heading = turnToward(w.heading, headingTo(w.ends[w.from], goal), dt * 8);
    if (w.moving) {
      const left = Math.hypot(goal.x - w.x, goal.z - w.z);
      const step = Math.min(1, (w.pace * dt) / left);
      w.x += (goal.x - w.x) * step;
      w.z += (goal.z - w.z) * step;
      if (step === 1) {
        w.from = 1 - w.from;
        w.moving = false;
      }
    }
    // 利用者の車は止めず、町の住人と同じく跳んで下を通す
    w.dodging = threatsTo(w, cars).length > 0;
    w.height = w.dodging ? Math.min(DODGE_HEIGHT, w.height + RISE_SPEED * dt) : Math.max(0, w.height - FALL_SPEED * dt);
  }
}
