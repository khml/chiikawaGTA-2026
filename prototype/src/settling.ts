// 遊び始めてからしばらくの、1コマの仕事の配り方。後回しにした支度を、遊びの計算と重ねすぎない。

// 始めは、どの処理も初めて通るので遅い。遅れた分をまとめて計算すると、次のコマがさらに遅れて止まって見える
const START_SECONDS = 1;
const START_TICKS = 2;
// 支度が残る間も、同じように遅れが遅れを呼ぶ。1秒に15回描ければ遊びの速さは変わらず、10回でも3分の2の速さで動く。
// これより少ないと、歩くのが目に見えて遅い。多いと、計算だけで次のコマも遅れる
const PREPARING_TICKS = 4;
// 支度のすぐあとは、作った物を初めて描くので、まだ遅い
const CALM_SECONDS = 1;
// 1コマのうち、後回しにした支度に使ってよい時間。前のコマが遅ければ減らす。
// 1つずつに減らすと何十秒もかかり、隣のエリアへ先に着いて、残りを一度に作ることになる
const LATER_MILLISECONDS = 8;
const LATER_MILLISECONDS_WHEN_SLOW = 4;
const SLOW_SECONDS = 1 / 20;
// 遠く用の粗い形は、支度が残る間はこのコマ数に1回だけ、支度を休んで作る
const COARSE_EVERY = 3;

export interface Share {
  /** 進めてよい刻みの数。 */
  ticks: number;
  /** 後回しにした支度に使ってよい時間。0 なら行わない。 */
  later: number;
  /** 遠く用の粗い形を作ってよいか。 */
  coarse: boolean;
}

export class Settling {
  /** 最初の1コマを描き終えた時刻。最初の1コマは長いので、始まりには数えない。 */
  opened: number | undefined;
  frames = 0;
  preparedAt = -Infinity;

  /** now は秒。elapsed は前のコマからの秒数、left は支度が残っているか。 */
  share(now: number, elapsed: number, left: boolean): Share {
    this.frames++;
    // 最初の1コマは、ロード画面が消えるのを待たせない
    if (this.frames === 1) return { ticks: START_TICKS, later: 0, coarse: false };
    this.opened ??= now;
    if (left) this.preparedAt = now;
    const starting = now - this.opened < START_SECONDS;
    const ticks = starting ? START_TICKS : now - this.preparedAt < CALM_SECONDS ? PREPARING_TICKS : Infinity;
    // 次の1コマは、最初の描画の長い遅れを引き継いでいる
    if (this.frames === 2) return { ticks, later: 0, coarse: false };
    const coarse = !starting && (!left || this.frames % COARSE_EVERY === 0);
    const later = !left || coarse ? 0 : elapsed > SLOW_SECONDS ? LATER_MILLISECONDS_WHEN_SLOW : LATER_MILLISECONDS;
    return { ticks, later, coarse };
  }

  /** 始まりから seconds 秒が過ぎたか。 */
  past(now: number, seconds: number) {
    return this.opened !== undefined && now - this.opened > seconds;
  }
}
