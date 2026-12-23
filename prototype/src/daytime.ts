// 昼と夜の移り変わり。見た目は「夜の深さ」0（昼）〜1（夜）だけから決めるので、ここでは描画を扱わない。

export const CYCLE_SECONDS = 480;
// 昼を長くとる。夕方と明け方は55秒かけて変わる
export const DUSK_TIME = 230;
export const NIGHT_TIME = 285;
export const DAWN_TIME = 425;
export const TOGGLE_SECONDS = 1.5;

const smooth = (x: number) => x * x * (3 - 2 * x);

export function nightAt(time: number) {
  const t = ((time % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  if (t < DUSK_TIME) return 0;
  if (t < NIGHT_TIME) return smooth((t - DUSK_TIME) / (NIGHT_TIME - DUSK_TIME));
  if (t < DAWN_TIME) return 1;
  return 1 - smooth((t - DAWN_TIME) / (CYCLE_SECONDS - DAWN_TIME));
}

type SkyName = "day" | "dusk" | "night";

/** 昼・夕焼け・夜の3色のうち、混ぜる2つと割合。切り替えボタンで急いで変えるときも夕焼けを通る。 */
export const mixAt = (night: number): [SkyName, SkyName, number] => (night < 0.5 ? ["day", "dusk", night * 2] : ["dusk", "night", night * 2 - 1]);

export class DayClock {
  time: number;
  /** 夜の深さ（0〜1）。 */
  night: number;
  /** 急いで切り替えている間の、始めの深さとたった秒数。 */
  fade: { from: number; elapsed: number } | null;
  held = false;

  constructor() {
    this.set(0);
  }

  /** 時刻を移し、見た目もすぐ合わせる。 */
  set(time: number) {
    this.time = time;
    this.night = nightAt(time);
    this.fade = null;
  }

  /** 昼と夜を行き来する。変わっている途中で押すと、向かっている先の反対へ向かう。 */
  toggle() {
    if (!this.held) this.fadeTo(nightAt(this.time) < 0.5 ? NIGHT_TIME : 0);
  }

  fadeTo(time: number) {
    this.time = time;
    this.fade = { from: this.night, elapsed: 0 };
  }

  /** 夜だけの遊びの間は、朝が来ないように時計を止め、切り替えも受け付けない。夕方と明け方に始めた分は、夜にしてから止める。 */
  holdNight(on: boolean) {
    if (on && !this.held && nightAt(this.time) < 1) this.fadeTo(NIGHT_TIME);
    this.held = on;
  }

  /** 時間を進め、夜になったら "nightfall"、朝になったら "daybreak" を返す。 */
  update(dt: number): "nightfall" | "daybreak" | null {
    const wasDark = this.night >= 0.5;
    if (!this.held) this.time += dt;
    this.night = nightAt(this.time);
    if (this.fade) {
      this.fade.elapsed += dt;
      const k = Math.min(1, this.fade.elapsed / TOGGLE_SECONDS);
      this.night = this.fade.from + (this.night - this.fade.from) * smooth(k);
      if (k === 1) this.fade = null;
    }
    const dark = this.night >= 0.5;
    return dark === wasDark ? null : dark ? "nightfall" : "daybreak";
  }
}
