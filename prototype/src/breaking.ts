// 植物と町の小物の、壊れ方と生え直し方の、時間ごとの姿。描画は扱わない。

/** 壊れて動いている物の姿。 */
export interface BreakPose {
  tip: number; wide: number; high: number; visible: boolean;
  slide?: number; rise?: number; spin?: number;
}

export const BREAK_STYLES = {
  bush: "squash",
  tree: "fall", palm: "fall", wood: "fall",
  hibiscus: "pop", toadstool: "pop",
};

export const PROP_STYLES = {
  table: "fall", signboard: "fall", desk: "fall", flag: "fall", cart: "fall",
  castle: "squash", pile: "squash", parasol: "fly", balloons: "rise", tub: "pop", campfire: "pop",
};

const GROW_SECONDS = 1.2;
const SPROUT = 0.12;
// 真横まで倒すと、かさや葉の半分が地面に埋まる
const FALLEN = 1.45;

const unit = (x: number) => Math.max(0, Math.min(1, x));

/** 倒れる、つぶれるあとに、縮んで消えるまで。 */
function fading(t: number, from: number, to: number, pose: Partial<BreakPose>): BreakPose {
  const left = 1 - unit((t - from) / (to - from));
  const { tip = 0, wide = 1, high = 1, ...moved } = pose;
  return { ...moved, tip, wide: wide * left, high: high * left, visible: left > 0 };
}

const POSES: Record<string, (t: number) => BreakPose> = {
  squash: (t) => {
    const press = unit(t / 0.2);
    return fading(t, 1, 1.5, { wide: 1 + 0.25 * press, high: 1 - 0.65 * press });
  },
  fall: (t) => {
    // だんだん速く倒れ、地面で一度はねる
    const bounce = t > 0.7 && t < 1 ? 0.09 * Math.sin(((t - 0.7) / 0.3) * Math.PI) : 0;
    return fading(t, 1.6, 2.1, { tip: FALLEN * unit(t / 0.7) ** 2 - bounce });
  },
  // slide は壊した向きへ、rise は上へ動いた長さ
  fly: (t) => fading(t, 0.9, 1.4, { tip: 2.2 * t, spin: 7 * t, slide: 5 * t, rise: Math.max(0, 6 * t - 4 * t * t) }),
  rise: (t) => fading(t, 2, 2.8, { rise: 0.55 * t * t }),
  pop: (t) => {
    const press = unit(t / 0.1);
    return fading(t, 0.1, 0.3, { wide: 1 + 0.2 * press, high: 1 - 0.4 * press });
  },
};

/**
 * 壊れてから t 秒の姿。tip は倒れた角度、wide と high は元の大きさに掛ける横と縦の倍率。
 * 飛ぶ物には、動いた長さ slide と rise、回った角度 spin も付く。
 */
export const breakPose = (style: string, t: number) => POSES[style](t);

/** 生え直しはじめて t 秒の大きさ。少し行き過ぎてから元の大きさに落ち着く。done のあとは変わらない。 */
export function growth(t: number) {
  const k = unit(t / GROW_SECONDS) - 1;
  const eased = 1 + 2.7 * k ** 3 + 1.7 * k ** 2;
  return k < 0 ? { size: SPROUT + (1 - SPROUT) * eased, done: false } : { size: 1, done: true };
}

/** 上向きの物の先が direction（水平の単位ベクトル {x,z}）へ倒れる回転軸。 */
export const fallAxis = ({ x, z }: { x: number; z: number }) => ({ x: z, y: 0, z: -x });
