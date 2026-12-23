// いまの町の様子から、流す曲を決める。描画と音の再生に依存しない。

interface Scene {
  area: string; night: number;
  concert?: unknown; chimera?: unknown; scare?: unknown; indoors?: unknown;
}

/** エリアや昼夜が変わっても、この秒数続くまでは曲を替えない。 */
export const HOLD = 1.2;
// 夜の深さがこの幅を越えるまでは昼夜を変えず、夕方や明け方の途中で曲が揺れないようにする
const NIGHT_FROM = 0.55;
const DAY_FROM = 0.45;

/**
 * 毎コマ呼ぶと、流す曲の名前を返す。町の曲を止める場面では null。
 * area はエリアの id、night は夜の深さ、そのほかは、その場面の間 true。
 */
export function createChooser() {
  let current: string | null = null;
  let pending: string | null = null;
  let waited = 0;
  let dark = false;
  return (dt: number, { area, night, concert, chimera, scare, indoors }: Scene) => {
    dark = night >= NIGHT_FROM || (dark && night > DAY_FROM);
    if (concert || chimera || scare || indoors) return (current = pending = null);
    const wanted = `${area}-${dark ? "night" : "day"}`;
    // 場面から町へ戻ったときは、待たせない
    if (current === null || wanted === current) {
      current = wanted;
      pending = null;
      return current;
    }
    if (wanted !== pending) {
      pending = wanted;
      waited = 0;
    }
    waited += dt;
    if (waited >= HOLD) {
      current = wanted;
      pending = null;
    }
    return current;
  };
}
