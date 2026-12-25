// 追いつかない機器で、遅い理由に合った方だけを軽くする。町の計算が理由なら刻みを粗くし、描画が理由なら画質を1段ずつ下げる。
// 理由を見ずに画質を下げると、計算の遅い機器では、速くならないまま絵だけが粗くなる。
const TARGET_FPS = 40;
const SAMPLE_SECONDS = 2;
// 一度の不調で下げた画質を、ずっと引きずらない
const REMEMBERED_DAYS = 3;
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
// タブの切り替えなどで空いた時間は、描画の遅さではない
const PAUSE_SECONDS = 0.25;

export interface Level { pixelRatio: number; shadows: boolean; glow: boolean }

// 粗い絵は、町のどこでも目に付く。夜だけの光のにじみを、画素より先に外す
export const LEVELS: Level[] = [
  { pixelRatio: 2, shadows: true, glow: true },
  { pixelRatio: 2, shadows: true, glow: false },
  { pixelRatio: 1.5, shadows: false, glow: false },
  { pixelRatio: 1, shadows: false, glow: false },
];

/** 落ち着いた姿。coarse は、町の計算を粗い刻みで進めること。 */
export interface Settled { level: number; coarse: boolean }

// 決め方を変えたら増やす。前の決め方で下がりすぎた画質を、引き継がない
const RULE = 3;

interface Drawer { read(): any; write(value: unknown): unknown }

/** 前に遊んだときに落ち着いた姿。遅い機器で、重い画質から始め直さないために残す。 */
export class LevelMemory {
  drawer: Drawer;
  now: () => number;

  constructor(drawer: Drawer, now: () => number = Date.now) {
    this.drawer = drawer;
    this.now = now;
  }

  /** 無い、壊れている、古い、前の決め方の記録なら、いちばん良い姿。 */
  read(): Settled {
    const { level, coarse, rule, at } = this.drawer.read() ?? {};
    const age = this.now() - at;
    const usable = rule === RULE && LEVELS[level] && age >= 0 && age < REMEMBERED_DAYS * DAY_MILLISECONDS;
    return usable ? { level, coarse: coarse === true } : { level: 0, coarse: false };
  }

  write({ level, coarse }: Settled) {
    this.drawer.write({ level, coarse, rule: RULE, at: this.now() });
  }
}

export class Quality {
  apply: (level: Level) => void;
  level: number;
  /** 町の計算が追いつかないので、粗い刻みで進める。 */
  coarse: boolean;
  lowered: (settled: Settled) => void;
  /** 段階を固定した。 */
  pinned: boolean | undefined;
  seconds: number;
  /** seconds のうち、町の計算にかかった分。 */
  steps: number;
  frames: number;

  /** lowered は、遅いので段階を下げたり、刻みを粗くしたりしたときに呼ぶ。固定したときは呼ばない。 */
  constructor(apply: (level: Level) => void, { level, coarse }: Settled = { level: 0, coarse: false }, lowered: (settled: Settled) => void = () => {}) {
    this.apply = apply;
    this.level = level;
    this.coarse = coarse;
    this.lowered = lowered;
    this.reset();
    apply(LEVELS[level]);
  }

  /** 効果ごとの重さを実機で比べられるよう、段階を固定する。 */
  pin(level: number, coarse = level === LEVELS.length - 1) {
    this.level = level;
    this.coarse = coarse;
    this.pinned = true;
    this.apply(LEVELS[level]);
  }

  /** 始めの姿へ戻す。 */
  restore({ level, coarse }: Settled) {
    if (this.level !== level) this.apply(LEVELS[level]);
    Object.assign(this, { level, coarse });
    this.reset();
  }

  reset() {
    this.seconds = 0;
    this.steps = 0;
    this.frames = 0;
  }

  /** 1コマにかかった秒数と、そのうち町の計算にかかった秒数を受け取る。 */
  frame(seconds: number, steps = 0) {
    if (this.pinned || seconds <= 0 || seconds > PAUSE_SECONDS) return;
    this.seconds += seconds;
    this.steps += Math.min(steps, seconds);
    this.frames++;
    if (this.seconds < SAMPLE_SECONDS) return;
    if (this.frames / this.seconds < TARGET_FPS) this.lighten();
    this.reset();
  }

  /** 上げ直すと、重い場所を通るたびに画質が行き来して目立つので、軽くするだけにする。 */
  lighten() {
    const lowest = this.level === LEVELS.length - 1;
    const drawing = this.seconds - this.steps;
    // 計算がなければ届くなら、描く側に遅い理由はない
    const drawsInTime = this.frames / drawing >= TARGET_FPS;
    const drawingLonger = drawing > this.steps;
    if (!this.coarse && (drawsInTime || lowest || !drawingLonger)) this.coarse = true;
    // 刻みを粗くしても計算の方が長い機器では、絵を粗くしても速くならない
    else if (!lowest && drawingLonger) this.apply(LEVELS[++this.level]);
    else return;
    this.lowered({ level: this.level, coarse: this.coarse });
  }
}
