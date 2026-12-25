// きのこの谷の、踏むと弾むきのこの決まり。座標は谷の中心から。描画に依存しない。
import type { Point } from "../../movement.ts";

/** 踏むと、ぽふっと弾んで光る小さいきのこ。当たり判定はない。 */
export const PADS = [[-1.5, -2], [2, -0.5], [-0.5, 2], [3, 3], [-3.5, 1]].map(([x, z]) => ({ x, z }));
export const PAD_REACH = 0.75;
// 立ち止まった足元で鳴り続けないよう、ここまで離れるまで次を鳴らさない
export const PAD_REARM = 1.4;
export const BOUNCE_SECONDS = 1.2;
const WALKING = 0.2;

export class GlowPads {
  pads: Point[];
  private states: { armed: boolean; left: number }[];

  constructor(pads: Point[]) {
    this.pads = pads;
    this.states = pads.map(() => ({ armed: true, left: 0 }));
  }

  /** 踏んだきのこの番号を返す。なければ null。車の中と空の上からは踏めない。 */
  update(dt: number, walker: Point & { speed: number; driving?: boolean; flying?: boolean }): number | null {
    let stepped: number | null = null;
    this.pads.forEach((pad, i) => {
      const state = this.states[i];
      const gap = Math.hypot(walker.x - pad.x, walker.z - pad.z);
      state.left = Math.max(0, state.left - dt);
      if (gap > PAD_REARM) state.armed = true;
      if (!state.armed || gap > PAD_REACH || walker.speed < WALKING || walker.driving || walker.flying) return;
      state.armed = false;
      state.left = BOUNCE_SECONDS;
      stepped = i;
    });
    return stepped;
  }

  /** いまの高さの倍率。踏んだ直後につぶれて、だんだん収まる。 */
  squash(pad: number) {
    const k = this.states[pad].left / BOUNCE_SECONDS;
    return 1 - 0.3 * k * Math.cos((1 - k) * Math.PI * 5);
  }

  /** 光の強さ（0〜1）。 */
  glow(pad: number) {
    return this.states[pad].left / BOUNCE_SECONDS;
  }
}
