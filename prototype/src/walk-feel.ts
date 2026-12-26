// 歩きの手触り。スティックの倒し方から速さを決め、走り続けた分だけ速くし、視点を進む向きの後ろへ回す。描画に依存しない。
import type { Drawer } from "./drawer.ts";
import { type Point, turnToward } from "./movement.ts";

type Tilt = { x: number; y: number };
/** 視点。yaw は、見る相手から見たカメラの向き。sinceDrag は、手で動かしてからの秒数。 */
interface View { yaw: number; sinceDrag: number }

// 倒した量と速さの対応。真ん中に歩く速さの広い所を残すと、虫にそっと近づくときに指を細かく合わせなくてよい
const CREEP = { tilt: 0.18, speed: 0.55 };
const STEADY = { from: 0.45, to: 0.6 };
/** ここまで倒すと、いちばん速く走る。輪の端まで届かなくてもよいようにする。 */
export const FULL_TILT = 0.88;

/** スティックの傾きに応じた速さ。walk と run は、キーで歩くときと走るときの速さ。 */
export function paceOf({ x, y }: Tilt, walk: number, run: number) {
  const tilt = Math.hypot(x, y);
  if (tilt >= FULL_TILT) return run;
  if (tilt >= STEADY.to) return walk + (run - walk) * ((tilt - STEADY.to) / (FULL_TILT - STEADY.to));
  if (tilt >= STEADY.from) return walk;
  const slow = walk * CREEP.speed;
  return slow + (walk - slow) * Math.max(0, (tilt - CREEP.tilt) / (STEADY.from - CREEP.tilt));
}

/** 走り続けて出る速さの、走る速さに対する倍率。 */
export const DASH = 1.6;
// すぐに速くすると、狭い所で行き過ぎる
const DASH_AFTER = 0.8;
const DASH_GROW = 1.6;
// 角を曲がったとみなす向きの差。なだらかな道なりでは、速さを保つ
const CORNER = Math.cos(0.9);
// 望んだ速さのこれだけしか進めなければ、何かに当たっている
const BUMPED = 0.55;

/** 走り続けた長さ。 */
export class Dash {
  private seconds = 0;
  private way: number | null = null;

  /** running は走っているか、progress は望んだ速さに対して実際に進めた割合。返すのは、走る速さに掛ける倍率。 */
  update(dt: number, running: boolean, direction: Point, progress: number) {
    if (!running || !(direction.x || direction.z)) {
      this.seconds = 0;
      this.way = null;
      return 1;
    }
    const heading = Math.atan2(direction.x, direction.z);
    this.way ??= heading;
    const turned = Math.cos(heading - this.way) < CORNER;
    // 走り出しは速さが乗っていないので、当たったとは数えない
    if (turned || (this.seconds > DASH_AFTER && progress < BUMPED)) this.seconds = 0;
    this.way = turned ? heading : turnToward(this.way, heading, dt * 4);
    this.seconds += dt;
    return 1 + (DASH - 1) * Math.max(0, Math.min(1, (this.seconds - DASH_AFTER) / DASH_GROW));
  }
}

// 手で視点を動かした直後は、見たい所から勝手に離さない
export const REST_SECONDS = 1.5;
const TURN_SPEED = 1.8;
// 指の揺れで、まっすぐ歩いても視点が流れるのを防ぐ
const STILL = Math.sin(0.14);

/**
 * スティックで進む向きの後ろへ、視点を少しずつ回す。
 * 進む向きは視点から決まるので、すぐに真後ろへ回すと、横へ倒しただけでその場で回り続ける。
 * 手前へ倒したときは、振り返って引き返したいだけなので、ほとんど回さない。
 */
export function trail(view: View, direction: Point, dt: number) {
  view.sinceDrag += dt;
  if (view.sinceDrag <= REST_SECONDS || !(direction.x || direction.z)) return;
  const off = Math.atan2(direction.x, direction.z) + Math.PI - view.yaw;
  const side = Math.sin(off);
  const turn = Math.sign(side) * Math.max(0, Math.abs(side) - STILL) * ((1 + Math.cos(off)) / 2);
  view.yaw += turn * TURN_SPEED * dt;
}

/** 視点を自動で回すか。画面が動くと酔う人が切れるようにし、次に開いたときも残す。 */
export class Trailing {
  on: boolean;
  private drawer: Pick<Drawer, "read" | "write">;

  constructor(drawer: Pick<Drawer, "read" | "write">) {
    this.drawer = drawer;
    this.on = drawer.read()?.trailing !== false;
  }

  toggle() {
    this.on = !this.on;
    this.drawer.write({ trailing: this.on });
  }
}
