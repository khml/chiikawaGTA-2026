// 配る版を開き、起動が終わるまでのロード画面と、起動に失敗したときの画面を確かめる。
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.breakdown, paths.loading, paths.areas, paths.drawing, paths.settling, paths.frames, paths.build],
  suites: byScreen("loading", [undefined, PHONES[0]]),
};

const SITE = new URL("../dist/site/", import.meta.url);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
const TRIES = 120;
// 町を描いたコマと、起動の途中で顔の絵などを描いただけのコマを分ける数
const TOWN_DRAWS = 100;

/** 進み具合と、ロード画面が消えたときまでに1コマで描いた回数の最大を、ページの中で記録する。 */
const WATCH = `(() => {
  const seen = (window.__seen = { shares: [], most: 0 });
  let draws = 0;
  for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
    const draw = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...values) { draws++; return draw.apply(this, values); };
  }
  const count = () => { seen.most = Math.max(seen.most, draws); draws = 0; };
  requestAnimationFrame(function next() { count(); requestAnimationFrame(next); });
  document.addEventListener("DOMContentLoaded", () => {
    const loading = document.getElementById("loading");
    if (!loading) return;
    seen.first = !loading.hidden && loading.getBoundingClientRect().height === innerHeight;
    const bar = document.getElementById("loading-bar");
    new MutationObserver(() => seen.shares.push(Number(bar.getAttribute("aria-valuenow")))).observe(bar, { attributes: true });
    new MutationObserver(() => { if (loading.hidden) { count(); seen.drawn ??= seen.most; } }).observe(loading, { attributes: true });
  });
})()`;

export default async function ({ check, cmd, ev, ok, wait }) {
  let broken = () => false;
  const server = createServer(async (request, response) => {
    const path = request.url.split("?")[0].slice(1) || "index.html";
    if (path === "favicon.ico") return response.writeHead(204).end();
    const data = broken(path) ? null : await readFile(new URL(path, SITE)).catch(() => null);
    if (!data) return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": TYPES[extname(path)], "Cache-Control": "no-store" }).end(data);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  /** 開いて、condition が成り立つまで待つ。 */
  async function open(condition) {
    await cmd("Page.navigate", { url: "about:blank" });
    await cmd("Page.navigate", { url });
    for (let i = 0; i < TRIES; i++) {
      if (await ev(`location.href === '${url}' && !!(${condition})`).catch(() => false)) return true;
      await wait(250);
    }
    return false;
  }
  const failed = "!document.getElementById('loading-retry')?.hidden && document.getElementById('loading-retry')";
  try {
    await cmd("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
    check("ロード画面のあとに、遊び始められる", await open("window.game"));
    await ok("ページを開いた時から、画面の全体にロード画面が出ている", "__seen.first");
    const { shares, drawn } = await ev("__seen");
    check(`進み具合は、後ろへ戻らない（${shares.join("、")}）`, shares.length > 5 && shares.every((share, i) => !i || share >= shares[i - 1]));
    check("始まる前に、100%で止まって見えない", Math.max(...shares) < 100);
    check(`町を描いてから、ロード画面が消える（1コマに${drawn}回）`, drawn > TOWN_DRAWS);
    const early = await ev(`(() => {
      const marks = performance.getEntriesByType("mark"), ready = marks.find(({ name }) => name === "ready").startTime;
      return marks.filter(({ name, startTime }) => /^(built|whole)-/.test(name) && startTime < ready).map(({ name }) => name).join();
    })()`);
    check("起動中に作るのは、始める町の、町の中で見える景色だけ", early === "built-meadow", early);
    await ok("始まったあとは、ロード画面が残らない", "document.getElementById('loading').getClientRects().length === 0");

    // ここから先の失敗は、わざと起こした物なので、エラーに数えない
    for (const domain of ["Log", "Runtime"]) await cmd(`${domain}.disable`);
    for (const [name, type] of [["モデル", ".glb"], ["プログラム", ".js"], ["物理エンジン", ".wasm"]]) {
      broken = (path) => path.endsWith(type);
      check(`${name}を読めないと、「もう一度開く」ボタンが出る`, await open(failed));
      await ok(`${name}を読めないと、起動できなかったことが文で出る`, "document.getElementById('message').textContent.includes('起動できませんでした')");
      await ok(`${name}を読めないとき、動きと進み具合は消える`, "['loading-walk', 'loading-bar'].every((id) => document.getElementById(id).hidden)");
      await ok("ボタンの全体が画面に入り、指で押せる大きさがある",
        "(() => { const r = document.getElementById('loading-retry').getBoundingClientRect(); return r.height >= 40 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()");
    }
    broken = () => false;
    await ev("document.getElementById('loading-retry').click()");
    let again = false;
    for (let i = 0; i < TRIES && !again; i++) {
      await wait(250);
      again = await ev("!!window.game").catch(() => false);
    }
    check("「もう一度開く」を押すと、遊び始められる", again);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
