// 描画が追いつかない機器で、画質を1段ずつ下げる。
const TARGET_FPS = 40;
const SAMPLE_SECONDS = 2;
// 一度の不調で下げた画質を、ずっと引きずらない
const REMEMBERED_DAYS = 3;
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
// タブの切り替えなどで空いた時間は、描画の遅さではない
const PAUSE_SECONDS = 0.25;

export interface Level { pixelRatio: number; shadows: boolean; glow: boolean }

export const LEVELS: Level[] = [
  { pixelRatio: 2, shadows: true, glow: true },
  { pixelRatio: 1.5, shadows: true, glow: false },
  { pixelRatio: 1.25, shadows: false, glow: false },
  { pixelRatio: 1, shadows: false, glow: false },
];

interface Drawer { read(): any; write(value: unknown): unknown }

/** 前に遊んだときに落ち着いた段階。遅い機器で、重い画質から始め直さないために残す。 */
export class LevelMemory {
  drawer: Drawer;
  now: () => number;

  constructor(drawer: Drawer, now: () => number = Date.now) {
    this.drawer = drawer;
    this.now = now;
  }

  /** 無い、壊れている、古い記録なら0。 */
  read() {
    const { level, at } = this.drawer.read() ?? {};
    const age = this.now() - at;
    return LEVELS[level] && age >= 0 && age < REMEMBERED_DAYS * DAY_MILLISECONDS ? level : 0;
  }

  write(level: number) {
    this.drawer.write({ level, at: this.now() });
  }
}

export class Quality {
  apply: (level: Level) => void;
  level: number;
  lowered: (level: number) => void;
  /** 段階を固定した。 */
  pinned: boolean | undefined;
  seconds: number;
  frames: number;

  /** lowered は、遅いので段階を下げたときに呼ぶ。固定したときは呼ばない。 */
  constructor(apply: (level: Level) => void, level = 0, lowered: (level: number) => void = () => {}) {
    this.apply = apply;
    this.level = level;
    this.lowered = lowered;
    this.reset();
    apply(LEVELS[level]);
  }

  /** 効果ごとの重さを実機で比べられるよう、段階を固定する。 */
  pin(level: number) {
    this.level = level;
    this.pinned = true;
    this.apply(LEVELS[level]);
  }

  /** 画質をこれ以上下げられず、描く以外の仕事も減らすべき機器か。 */
  get lowest() {
    return this.level === LEVELS.length - 1;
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
    if (this.frames / this.seconds < TARGET_FPS && this.level < LEVELS.length - 1) {
      this.apply(LEVELS[++this.level]);
      this.lowered(this.level);
    }
    this.reset();
  }
}
