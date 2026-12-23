// 実機で描き方の速さを見比べるための表示。遊ぶときは出さない。
import { slowFrame } from "./bench-plan.ts";

const SAMPLE_SECONDS = 1;
// 取り寄せと組み立ての、どちらが起動を延ばしているかを分ける。プログラムは、モデルが届いてから動き出す
const arrived = performance.now();

/**
 * 起動にかかった時間の内訳を集める。描き方が決まったら作り、1コマ描くたびに frame を呼ぶ。
 * 絵は最初の1コマで、機器によっては描き方の準備が長い。
 */
export function createStartup() {
  const prepared = performance.now();
  let first;
  return {
    frame() {
      first ??= performance.now();
    },
    /** 秒。起動が終わる前は null。 */
    read() {
      const [town, ready] = ["town", "ready"].map((name) => performance.getEntriesByName(name)[0]?.startTime);
      if (!ready) return null;
      const parts = { 取り寄せ: arrived, 町: town, 支度: prepared, 絵: first, 仕上げ: Math.max(first, ready) };
      const ends = Object.values(parts);
      return {
        total: ends.at(-1) / 1000,
        parts: Object.keys(parts).map((name, i) => /** @type {[string, number]} */ ([name, (ends[i] - (ends[i - 1] ?? 0)) / 1000])),
      };
    },
  };
}

/** 1コマの秒数を渡すたびに集め、1秒ごとに「描き方、コマ数、遅いほうの5%にあたる1コマの時間、描画の回数、三角形の数、画質の段階（0が最も良い）、起動にかかった時間と、その内訳」を書く。 */
export function createMeter(name, drawn, quality) {
  const label = document.body.appendChild(document.createElement("output"));
  label.id = "meter";
  label.style.cssText = "position:fixed;left:50%;top:4px;transform:translateX(-50%);z-index:9;padding:2px 8px;font:12px monospace;color:#fff;background:#000a;pointer-events:none";
  let times = [];
  let total = 0;
  const startup = createStartup();
  const startupText = () => {
    const taken = startup.read();
    if (!taken) return "起動中";
    return `起動${taken.total.toFixed(1)}秒（${taken.parts.map(([name, part]) => name + part.toFixed(1)).join(" ")}）`;
  };
  return (seconds) => {
    startup.frame();
    if (seconds <= 0) return;
    times.push(seconds);
    total += seconds;
    if (total < SAMPLE_SECONDS) return;
    const slow = slowFrame(times);
    label.textContent = `${name} ${(times.length / total).toFixed(0)}fps ${(slow * 1000).toFixed(0)}ms ${drawn.calls}回 ${(drawn.triangles / 10_000).toFixed(0)}万 画質${quality.level} ${startupText()}`;
    times = [];
    total = 0;
  };
}
