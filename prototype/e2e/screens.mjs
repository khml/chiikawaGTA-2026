export const PHONES = [
  [390, 844],
  [320, 568],
  [568, 320],
];
// ブラウザの帯を除いた基準の画面。遊び切る確認まで増やすと長くなるので、部品の位置、カメラの距離、描く量を見る確認だけに使う
export const SCREENS = [
  [390, 664],
  [750, 330],
];
// 遊びの流れの全部は、パソコンと縦のスマートフォンで確かめる。同じ流れをほかの画面で繰り返すと、全件の時間の多くを占める。
// 印の付いた確認は、その画面でしか起きない不具合（はみ出し、重なり、指の操作）までを見て終える。画面ごとの差は、各ファイルの brief の所にある
export const brief = (phone) => Boolean(phone) && ![PHONES[0], SCREENS[0]].includes(phone);

/** 同じ遊びを画面ごとに起動する。パソコンの確認名には寸法を付けない。 */
export function byScreen(file, screens, { prefix = file, hash, shorten = false } = {}) {
  return screens.map((phone) => ({
    name: [prefix, phone?.join("x")].filter(Boolean).join("-"), file, phone,
    ...(hash !== undefined ? { hash } : {}),
    ...(shorten ? { brief: brief(phone) } : {}),
  }));
}
