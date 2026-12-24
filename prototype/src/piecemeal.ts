// 重い支度を、少しずつ進められる形にする。まとめて行うと、起動が延びるか、遊んでいる画面が止まる。

/** yield のたびに休める支度。 */
export type Steps<T = void> = Generator<undefined, T, undefined>;

/** 残りを、休まずに最後まで進める。 */
export function finish<T>(steps: Steps<T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value as T;
  }
}

/** ふつうに呼べば最後まで進み、.steps で呼べば yield のたびに休む関数。少しずつ進めない呼び手に、書き方を変えさせない。 */
export function inSteps<A extends any[], T>(steps: (...args: A) => Steps<T>) {
  return Object.assign((...args: A): T => finish(steps(...args)), { steps });
}

/** 遊び始めてから、1コマに少しずつ進める支度の列。足した順に進める。 */
export class Later {
  works: Steps[] = [];

  add(steps: Steps) {
    this.works.push(steps);
  }

  /** milliseconds を超えるまで進める。短くても、1つは進める。 */
  run(milliseconds: number) {
    const until = performance.now() + milliseconds;
    do {
      if (this.works[0]?.next().done) this.works.shift();
    } while (this.works.length && performance.now() < until);
  }

  finish() {
    while (this.works.length) finish(this.works.shift());
  }
}
