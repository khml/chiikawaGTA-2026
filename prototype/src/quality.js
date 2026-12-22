// 描画が追いつかない機器で、画質を1段ずつ下げる。
const TARGET_FPS = 40;
const SAMPLE_SECONDS = 2;
// タブの切り替えなどで空いた時間は、描画の遅さではない
const PAUSE_SECONDS = 0.25;

export const LEVELS = [
  { pixelRatio: 2, shadows: true },
  { pixelRatio: 1.5, shadows: true },
  { pixelRatio: 1.25, shadows: false },
  { pixelRatio: 1, shadows: false },
];

export class Quality {
  constructor(apply) {
    this.apply = apply;
    this.level = 0;
    this.reset();
    apply(LEVELS[0]);
  }

  reset() {
    this.seconds = 0;
    this.frames = 0;
  }

  /** 1コマにかかった秒数を受け取る。 */
  frame(seconds) {
    if (seconds <= 0 || seconds > PAUSE_SECONDS) return;
    this.seconds += seconds;
    this.frames++;
    if (this.seconds < SAMPLE_SECONDS) return;
    // 上げ直すと、重い場所を通るたびに画質が行き来して目立つので、下げるだけにする
    if (this.frames / this.seconds < TARGET_FPS && this.level < LEVELS.length - 1) this.apply(LEVELS[++this.level]);
    this.reset();
  }
}
