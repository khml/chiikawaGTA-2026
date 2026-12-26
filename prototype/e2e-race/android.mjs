// APKの中身をそのままアプリと同じURLで開く。端末のジェスチャーや実際の音は別途実機で確認する。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { launch } from "./chrome.mjs";

const root = "https://appassets.androidplatform.net/assets/race/";
const apk = process.argv[2] ?? "../android/app/build/outputs/apk/debug/app-debug.apk";
const unzip = (...args) => execFileSync("unzip", args, { maxBuffer: 16 * 1024 * 1024 });
const files = new Map();
for (const path of unzip("-Z1", apk).toString().split("\n")) {
  if (path.startsWith("assets/race/")) files.set("/" + path, unzip("-p", apk, path));
}
function intercept(url) {
  assert.ok(url.startsWith(root), "同梱先の外への通信 " + url);
  const path = new URL(url).pathname;
  const bytes = files.get(path);
  const type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".html") ? "text/html" : "application/octet-stream";
  return {
    responseCode: bytes ? 200 : 404,
    responseHeaders: [{ name: "Content-Type", value: type + "; charset=utf-8" }],
    body: bytes?.toString("base64"),
  };
}
const phone = [360, 720];

async function check(name, path, run, beforeLoad) {
  const page = await launch({ url: root + path, phone, intercept, beforeLoad });
  try {
    await run(page);
    assert.deepEqual(page.errors, []);
    console.log("ok", name);
  } finally {
    await page.close();
  }
}

await check("指2本で操作中に戻ると車と時計が止まり、続けるまで走らない", "index.html", async ({ ev, cmd, until, touch, wait }) => {
  await until("window.raceHost && race.screen === 'title'");
  assert.equal(await ev("raceHost.back()"), false);
  await ev("document.querySelector('#help-toggle').click(); document.querySelector('#begin').click()");
  assert.equal(await ev("race.lesson !== null"), true);
  await ev("raceHost.back(); document.getElementById('quit').click()");
  assert.equal(await ev("race.screen"), "select", "練習を中断してコースを選び直せる");
  await ev("document.querySelector('#courses button').click(); race.advance(4)");
  const point = (id, dx = 0) => ev(`(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return { x: r.x + r.width / 2 + ${dx}, y: r.y + r.height / 2 }; })()`);
  await touch([{ id: 1, ...await point("steer", 55) }, { id: 2, ...await point("drift") }]);
  await until("race.kart.drift !== 0");
  await ev("race.advance(0.85, {steer: -1, drift: true})");
  assert.ok(await ev("race.kart.level > 0 && race.sound.on"));
  assert.equal(await ev("raceHost.back()"), true);
  const snapshot = "JSON.stringify([race.karts, race.state])";
  const stopped = await ev(snapshot);
  await touch([]);
  await ev("raceHost.interrupt()");
  await wait(350);
  assert.equal(await ev(snapshot), stopped);
  assert.equal(await ev("document.querySelector('#knob').style.transform"), "");
  await ev("document.querySelector('#continue').click()");
  await until(snapshot + " !== " + JSON.stringify(stopped));
  assert.equal(await ev("race.kart.drift === 0 && race.kart.boost === 0"), true);
  await cmd("Emulation.setDeviceMetricsOverride", { width: 720, height: 360, deviceScaleFactor: 1, mobile: true });
  await until("innerWidth === 720 && race.screen === 'race' && race.state.time > 0");
  assert.ok(await ev(`["#item","#steer","#drift","#pause"].every(id => {
    const r = document.querySelector(id).getBoundingClientRect();
    return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  })`));
  await ev("raceHost.interrupt()");
  assert.ok(await ev("!document.querySelector('#paused').hidden"));
  await ev("document.getElementById('quit').click()");
  assert.equal(await ev("race.screen"), "select", "本戦を中断してコースを選び直せる");
  await ev("document.getElementById('sound').click()");
  await cmd("Page.reload");
  await until("window.raceHost && race.screen === 'title'");
  assert.ok(await ev("!race.sound.on && document.getElementById('help-toggle').textContent.endsWith('切')"));
  await ev("document.getElementById('begin').click()");
  assert.equal(await ev("race.screen"), "select");
  assert.ok(await ev("raceHost.back() && race.screen === 'title'"));
});

const messaging = `
  window.RaceStartup = {
    postMessage(request) {
      if (request !== "title" || race.karts.length !== 4 || race.screen !== "title") throw Error("表題の描画前");
      const button = document.getElementById("begin");
      const r = button.getBoundingClientRect();
      if (button.closest("[inert]") || document.elementFromPoint(r.x + r.width/2, r.y + r.height/2) !== button) throw Error("表題を操作できない");
      const processMs = sessionStorage.attempted ? undefined : 1720;
      sessionStorage.attempted = "yes";
      const reply = () => this.onmessage({ data: JSON.stringify({ version: "3.1.2-bench", android: "15", model: "試験", webView: "141", processMs }) });
      if (window.holdReply) window.releaseStartup = reply;
      else reply();
    }
  };
`;

await check("はじめるに指を置いてから離すまでに起動応答が届いても自動測定が割り込まない", "bench.html", async ({ ev, until, touch }) => {
  await until("!!window.releaseStartup");
  const point = await ev("(() => { const r = document.getElementById('begin').getBoundingClientRect(); return {x: r.x + r.width/2, y: r.y + r.height/2}; })()");
  await touch([{ id: 1, ...point }]);
  await ev("window.releaseStartup()");
  assert.equal(await ev("race.screen"), "title");
  await touch([]);
  await until("window.race?.lesson && !!window.releaseStartup");
  assert.ok(await ev("!document.getElementById('ui').inert && document.getElementById('bench-progress').hidden"));
  assert.equal(await ev("race.screen"), "race");
}, "window.holdReply = true;" + messaging);

await check("自動測定を中断すると結果を無効にし、再測定で起動値を使い回さない", "bench.html", async ({ ev, cmd, until }) => {
  await until("window.race?.screen === 'race'");
  assert.equal(await ev("sessionStorage.attempted"), "yes", "操作可能な表題と4台がそろった後に試験用の受信口へ起動通知が届く");
  await ev("raceHost.interrupt()");
  assert.ok(await ev("!document.getElementById('cancelled').hidden && document.getElementById('bench').hidden"));
  await ev("document.getElementById('retry').click()");
  await until("window.race?.screen === 'race'");
  await until("window.race?.screen === 'bench' && !document.getElementById('bench').hidden", 180);
  const text = await ev("document.querySelector('#report textarea').value");
  assert.match(text, /3\.1\.2-bench　試験/);
  assert.match(text, /プロセス開始から 今回の記録なし/);
  assert.match(text, /ゲームの読み込み [\d.]+秒/);
  assert.deepEqual([...text.matchAll(/^(.+)　平均 [\d.]+fps　遅い所 [\d.]+fps$/gm)].map((m) => m[1]), ["くさはら", "はまべ", "もりのみち", "ゆきやま"]);
  await cmd("Browser.grantPermissions", { origin: await ev("location.origin"), permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await ev("document.querySelector('#report button').click()");
  await until("document.querySelector('#report [role=status]').textContent.includes('コピーしました')");
  assert.equal(await ev("navigator.clipboard.readText()"), text);
  await ev(`Object.defineProperty(navigator, "clipboard", { value: {writeText: async () => {throw Error()} } });
    document.execCommand = () => false; document.querySelector("#report button").click();`);
  await until("document.querySelector('#report [role=status]').textContent.includes('長押し')");
  assert.equal(await ev("(() => { const box = document.activeElement; return box.value.slice(box.selectionStart, box.selectionEnd); })()"), text);
  await ev("document.querySelector('#report a').click()");
  await until("window.race?.screen === 'title' && location.search === '?play'");
  await ev("document.getElementById('measure').click()");
  await until("window.race?.screen === 'race'");
  await ev("document.querySelector('#bench-progress a').click()");
  await until("window.race?.screen === 'title' && location.search === '?play'");
}, messaging);

const model = [...files.keys()].find((name) => name.endsWith(".glb"));
files.delete(model);
await check("モデルを取得できない場合は不足したファイルを表示する", "index.html", async ({ ev, until }) => {
  await until("document.getElementById('notice')?.textContent.includes('読めません')");
  assert.ok(await ev("document.getElementById('notice').textContent.includes(" + JSON.stringify(model.split("/").pop()) + ")"));
});
