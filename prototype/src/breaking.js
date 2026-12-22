// 植物の壊れ方と生え直し方の、時間ごとの姿。描画は扱わない。

export const BREAK_STYLES = {
  bush: "squash",
  tree: "fall", palm: "fall", wood: "fall",
  hibiscus: "pop", toadstool: "pop",
};

const GROW_SECONDS = 1.2;
const SPROUT = 0.12;
// 真横まで倒すと、かさや葉の半分が地面に埋まる
const FALLEN = 1.45;

const unit = (x) => Math.max(0, Math.min(1, x));

/** 倒れる、つぶれるあとに、縮んで消えるまで。 */
function fading(t, from, to, pose) {
  const left = 1 - unit((t - from) / (to - from));
  return { tip: pose.tip ?? 0, wide: (pose.wide ?? 1) * left, high: (pose.high ?? 1) * left, visible: left > 0 };
}

const POSES = {
  squash: (t) => {
    const press = unit(t / 0.2);
    return fading(t, 1, 1.5, { wide: 1 + 0.25 * press, high: 1 - 0.65 * press });
  },
  fall: (t) => {
    // だんだん速く倒れ、地面で一度はねる
    const bounce = t > 0.7 && t < 1 ? 0.09 * Math.sin(((t - 0.7) / 0.3) * Math.PI) : 0;
    return fading(t, 1.6, 2.1, { tip: FALLEN * unit(t / 0.7) ** 2 - bounce });
  },
  pop: (t) => {
    const press = unit(t / 0.1);
    return fading(t, 0.1, 0.3, { wide: 1 + 0.2 * press, high: 1 - 0.4 * press });
  },
};

/** 壊れてから t 秒の姿。tip は倒れた角度、wide と high は元の大きさに掛ける横と縦の倍率。 */
export const breakPose = (style, t) => POSES[style](t);

/** 生え直しはじめて t 秒の大きさ。少し行き過ぎてから元の大きさに落ち着く。done のあとは変わらない。 */
export function growth(t) {
  const k = unit(t / GROW_SECONDS) - 1;
  const eased = 1 + 2.7 * k ** 3 + 1.7 * k ** 2;
  return k < 0 ? { size: SPROUT + (1 - SPROUT) * eased, done: false } : { size: 1, done: true };
}

/** 上向きの物の先が direction（水平の単位ベクトル {x,z}）へ倒れる回転軸。 */
export const fallAxis = ({ x, z }) => ({ x: z, y: 0, z: -x });
