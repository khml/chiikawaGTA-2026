// 遊ぶ人の手ざわり。視点の向き、ハンドルの切れ方、手を離したときの手助けを、描画に依存せず計算する。
import type { Course } from "./course.ts";
import type { Kart, KartInput } from "./drive.ts";

const VIEW_AHEAD = 10;
const VIEW_FOLLOW = 2.5;
/** 視点が回る速さの上限（ラジアン毎秒）。これより速いと酔いやすい。 */
export const VIEW_TURN = 1.2;
const STEER_RATE = 4;
const ASSIST = 0.7;

const angle = (value: number) => Math.atan2(Math.sin(value), Math.cos(value));
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** 視点は車の向きでなく先の道の向きに付いて回るので、ハンドルを切っても画面は振られない。 */
export function viewYaw(yaw: number, kart: Kart, course: Course, dt: number) {
  const road = course.at(course.locate(kart.x, kart.z).s + VIEW_AHEAD).heading;
  return yaw + clamp(angle(road - yaw) * Math.min(1, VIEW_FOLLOW * dt), VIEW_TURN * dt);
}

/** キーは入と切しかないので、少しずつ切る。反対へ切り返すときは、戻す時間を待たせない。 */
export function easeSteer(now: number, want: number, dt: number) {
  const from = now * want < 0 ? 0 : now;
  return from + clamp(want - from, STEER_RATE * dt);
}

/** 手を離している間だけ、道に沿うように切る。自分で切っている間は何もしない。 */
export function assist(input: KartInput, kart: Kart, course: Course): KartInput {
  if (input.steer || input.drift) return input;
  const { s, side } = course.locate(kart.x, kart.z);
  const aim = course.at(s + 6 + kart.speed * 0.3, clamp(side, course.half - 1.5));
  const off = angle(Math.atan2(aim.x - kart.x, aim.z - kart.z) - kart.heading);
  return { ...input, steer: clamp(off * 2, ASSIST) };
}
