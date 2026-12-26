import test from "node:test";
import assert from "node:assert/strict";
import { measureFrames, reportText, titleTime } from "../src/race/bench.ts";

function frames(...times) {
  return async () => {
    assert.ok(times.length, "測定時間に達したら次の描画を待たない");
    return times.shift();
  };
}

test("表題を描いた次のフレームで起動時間を記録し、5秒超を切り捨てない", async () => {
  assert.equal(await titleTime(frames(4800, 5000)), "5.000");
  assert.equal(await titleTime(frames(4800, 5000.1)), "5.001");
});

test("描画と描画の間だけを測り、20コマのうち19番目の間隔を遅い所とする", async () => {
  const times = Array.from({ length: 19 }, (_, i) => 1000 + 25 * i);
  assert.deepEqual(await measureFrames(frames(...times, 1484, 1550), 0.5), { mean: "36.3", slow: "29.4" });
});

test("平均40fps、遅い所30fpsにわずかに届かない値を合格に見せない", async () => {
  assert.deepEqual(await measureFrames(frames(0, 16.8, 50.2), 0.05), { mean: "39.8", slow: "29.9" });
  assert.deepEqual(await measureFrames(frames(0, 25, 50), 0.05), { mean: "40.0", slow: "40.0" });
});

test("コピーする文章は起動時間の桁を保ち、コースごとの平均と遅い所を単位付きで1行ずつ載せる", () => {
  assert.equal(reportText("5.001", [
    { name: "くさはら", mean: "40.0", slow: "29.9" },
    { name: "はまべ", mean: "59.8", slow: "30.0" },
  ]), "くさはらグランプリ\n表題まで 5.001秒\nくさはら　平均 40.0fps　遅い所 29.9fps\nはまべ　平均 59.8fps　遅い所 30.0fps");
});

test("Androidのコピーには版と測定条件を添え、全体の起動時間と紛らわしい表現を避ける", () => {
  const info = { version: "3.1.2-bench", android: "15", model: "A", webView: "141.0", renderer: "WebGL 2" };
  const cold = reportText("0.810", [], { ...info, processMs: 1753 });
  assert.match(cold, /3\.1\.2-bench　A\nAndroid 15　WebView 141\.0\nWebGL 2　各コース 準備0\.5秒・測定8秒/);
  assert.match(cold, /プロセス開始から 1\.753秒（参考）\nゲームの読み込み 0\.810秒（参考）/);
  assert.doesNotMatch(cold, /表題まで/);
  assert.match(reportText("0.650", [], info), /プロセス開始から 今回の記録なし/);
});
