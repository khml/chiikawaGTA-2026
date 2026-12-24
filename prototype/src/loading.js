// 起動の進み具合を、ロード画面（index.html の LOADING）に出す。
// 描かれるまで待ち続けると、何もしない時間が起動に足される。間に合わなければ、次の区切りで描かれるのに任せる
const PAINT_MILLISECONDS = 20;
// 区切りのたびには待たない。この間は、丸の動きだけが続く
const STILL_MILLISECONDS = 600;

const screen = () => /** @type {any} */ (globalThis).LOADING;

let painted = 0;

/** 進み具合を書き、しばらく画面が変わっていなければ、出るまで待つ。続けて計算すると、文字を変えても画面は前のままになる。 */
export async function reach(share, text) {
  screen().show(share, text);
  if (performance.now() - painted < STILL_MILLISECONDS) return;
  await /** @type {Promise<void>} */ (new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    // 裏に回したタブでも、ここで起動が止まらない
    setTimeout(resolve, PAINT_MILLISECONDS);
  }));
  painted = performance.now();
}

export const finish = () => screen().done();
export const fail = (reason) => screen().fail(reason);
