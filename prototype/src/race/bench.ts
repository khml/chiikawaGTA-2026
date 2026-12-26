type Frame = () => Promise<number>;

type Sample = { name: string; mean: string; slow: string };

type AndroidInfo = {
  version: string;
  android: string;
  model: string;
  webView: string;
  processMs?: number;
  renderer: string;
};

export function androidDetails(info: AndroidInfo) {
  const timing = info.processMs == null ? "今回の記録なし" : (info.processMs / 1000).toFixed(3) + "秒";
  return [
    "アプリ " + info.version + "　" + info.model,
    "Android " + info.android + "　WebView " + info.webView,
    info.renderer + "　各コース 準備0.5秒・測定8秒",
    "プロセス開始から " + timing + "（参考）",
  ].join("\n");
}

export function reportText(title: string, samples: Sample[], info?: AndroidInfo) {
  return [
    "くさはらグランプリ",
    ...(info ? [androidDetails(info), `ゲームの読み込み ${title}秒（参考）`] : [`表題まで ${title}秒`]),
    ...samples.map(({ name, mean, slow }) => `${name}　平均 ${mean}fps　遅い所 ${slow}fps`),
  ].join("\n");
}

/** 描画ループの最初のフレームが画面に出る機会を待ってから、走行に切り替える。 */
export async function titleTime(frame: Frame) {
  await frame();
  const shown = await frame();
  // 5秒を少しでも超えた記録が5秒以内に見えないようにする
  return (Math.ceil(shown) / 1000).toFixed(3);
}

export async function measureFrames(frame: Frame, seconds: number) {
  // 測定を始めた瞬間から最初の描画までの端数は、1コマに数えない
  const start = await frame();
  let last = start;
  const gaps: number[] = [];
  do {
    const now = await frame();
    gaps.push(now - last);
    last = now;
  } while (last - start < seconds * 1000);

  gaps.sort((a, b) => a - b);
  const slow = gaps[Math.ceil(gaps.length * 0.95) - 1];
  // 基準未満の値を切り上げて合格にしない
  const fps = (ms: number) => (Math.floor(10000 / ms) / 10).toFixed(1);
  return { mean: fps((last - start) / gaps.length), slow: fps(slow) };
}
