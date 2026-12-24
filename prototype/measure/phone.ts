// 手元で比べた増減の割合から、実機での速さを見込む。
import { TICK_SECONDS } from "../src/ticks.ts";

/** tick は1刻みの計算、draw は描く指示、rest はそれ以外にかかるミリ秒。 */
export interface Load { tick: number; draw: number; rest: number }

// 遅れた分を1コマに追う上限（src/ticks.ts の MOST_TICKS）
const MOST_TICKS = 4;
const SCREEN_FPS = 60;
const TICKS_PER_MILLISECOND = 1 / (TICK_SECONDS * 1000);

/** 実機の #bench=why の1行（fps、計算ms、描くms）を、1刻みあたりに直す。計算は、1コマに進んだ刻みの数だけ重なっている。 */
export function loadOf(fps: number, steps: number, draw: number): Load {
  const frame = 1000 / fps;
  return { tick: steps / (frame * TICKS_PER_MILLISECOND), draw, rest: frame - steps - draw };
}

/** 2026-12-24に利用者のスマートフォンで測った値（402×690、WebGL、画質の段階3）。測り直したら、VERSION と一緒に替える。 */
export const VERSION = "1ef7441";
export const PHONE: Record<string, Load> = {
  "草原・昼": loadOf(28, 20.7, 8.1),
  "森・夜": loadOf(41, 13.2, 5.9),
  "雨の日": loadOf(26, 24.1, 8.2),
};

/** 1コマが延びるほど進める刻みが増え、さらに延びる。その釣り合う長さから出す。 */
export function fpsOf({ tick, draw, rest }: Load) {
  const fixed = draw + rest;
  const share = tick * TICKS_PER_MILLISECOND;
  const most = fixed + MOST_TICKS * tick;
  const frame = share < 1 ? Math.min(most, fixed / (1 - share)) : most;
  return Math.min(SCREEN_FPS, 1000 / frame);
}

/** 手元で比べた比を、実機の値に掛ける。機器の遅さは計算と描く指示で違うので、分けて掛ける。 */
export const forecast = (load: Load, tickRatio: number, drawRatio: number) =>
  fpsOf({ ...load, tick: load.tick * tickRatio, draw: load.draw * drawRatio });
