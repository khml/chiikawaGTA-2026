// 描画が追いつかない機器で、画質を1段ずつ下げる。
const TARGET_FPS = 40;
const SAMPLE_SECONDS = 2;
// タブの切り替えなどで空いた時間は、描画の遅さではない
const PAUSE_SECONDS = 0.25;

export interface Level { pixelRatio: number; shadows: boolean; glow: boolean }

export const LEVELS: Level[] = [
  { pixelRatio: 2, shadows: true, glow: true },
  { pixelRatio: 1.5, shadows: true, glow: false },
  { pixelRatio: 1.25, shadows: false, glow: false },
  { pixelRatio: 1, shadows: false, glow: false },
];

export class Quality {
  apply: (level: Level) => void;
  level = 0;
  /** 段階を固定した。 */
  pinned: boolean | undefined;
  seconds: number;
  frames: number;

  constructor(apply: (level: Level) => void) {
    this.apply = apply;
    this.reset();
    apply(LEVELS[0]);
  }

  /** 効果ごとの重さを実機で比べられるよう、段階を固定する。 */
  pin(level: number) {
    this.level = level;
    this.pinned = true;
    this.apply(LEVELS[level]);
  }

  reset() {
    this.seconds = 0;
    this.frames = 0;
  }

  /** 1コマにかかった秒数を受け取る。 */
  frame(seconds: number) {
    if (this.pinned || seconds <= 0 || seconds > PAUSE_SECONDS) return;
    this.seconds += seconds;
    this.frames++;
    if (this.seconds < SAMPLE_SECONDS) return;
    // 上げ直すと、重い場所を通るたびに画質が行き来して目立つので、下げるだけにする
    if (this.frames / this.seconds < TARGET_FPS && this.level < LEVELS.length - 1) this.apply(LEVELS[++this.level]);
    this.reset();
  }
}
