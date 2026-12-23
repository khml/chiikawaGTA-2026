// 実機で描き方の速さを見比べるための表示。遊ぶときは出さない。
const SAMPLE_SECONDS = 1;
// 取り寄せと組み立ての、どちらが起動を延ばしているかを分ける。プログラムは、モデルが届いてから動き出す
const arrived = performance.now();

/** 1コマの秒数を渡すたびに集め、1秒ごとに「描き方、コマ数、遅いほうの5%にあたる1コマの時間、描画の回数、三角形の数、画質の段階（0が最も良い）、起動にかかった時間と、その内訳」を書く。 */
export function createMeter(name, drawn, quality) {
  const label = document.body.appendChild(document.createElement("output"));
  label.id = "meter";
  label.style.cssText = "position:fixed;left:50%;top:4px;transform:translateX(-50%);z-index:9;padding:2px 8px;font:12px monospace;color:#fff;background:#000a;pointer-events:none";
  let times = [];
  let total = 0;
  const prepared = performance.now();
  let first;
  /** 起動の内訳。絵は最初の1コマで、機器によっては描き方の準備が長い。 */
  const startup = () => {
    const [town, ready] = ["town", "ready"].map((name) => performance.getEntriesByName(name)[0]?.startTime);
    if (!ready) return "起動中";
    const parts = { 取り寄せ: arrived, 町: town, 支度: prepared, 絵: first, 仕上げ: Math.max(first, ready) };
    const ends = Object.values(parts);
    const seconds = (time) => (time / 1000).toFixed(1);
    return `起動${seconds(ends.at(-1))}秒（${Object.keys(parts).map((name, i) => name + seconds(ends[i] - (ends[i - 1] ?? 0))).join(" ")}）`;
  };
  return (seconds) => {
    first ??= performance.now();
    if (seconds <= 0) return;
    times.push(seconds);
    total += seconds;
    if (total < SAMPLE_SECONDS) return;
    const slow = times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)];
    label.textContent = `${name} ${(times.length / total).toFixed(0)}fps ${(slow * 1000).toFixed(0)}ms ${drawn.calls}回 ${(drawn.triangles / 10_000).toFixed(0)}万 画質${quality.level} ${startup()}`;
    times = [];
    total = 0;
  };
}
