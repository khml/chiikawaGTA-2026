// 起動の進み具合を、ロード画面（index.html の LOADING）に出す。
const PAINT_MILLISECONDS = 50;

const screen = () => /** @type {any} */ (globalThis).LOADING;

/** 進み具合を書き、画面に出るまで待つ。続けて計算すると、文字を変えても画面は前のままになる。 */
export function reach(share, text) {
  screen().show(share, text);
  return /** @type {Promise<void>} */ (new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    // 裏に回したタブでは描く機会が来ないので、起動がそこで止まらないようにする
    setTimeout(resolve, PAINT_MILLISECONDS);
  }));
}

export const finish = () => screen().done();
export const fail = (reason) => screen().fail(reason);
