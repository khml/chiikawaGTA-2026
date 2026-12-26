// 配る版を #bench=on で開き、操作しないで結果が出ること、記録と通信に触れないことを確かめる。
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { GOAL_SCENES, SCENES, WHY_SCENES } from "../src/bench-plan.ts";
import { paths } from "./paths.mjs";
import { PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.areaSizes, paths.drawing, paths.settling, paths.frames, paths.build, paths.bench],
  suites: [{ name: "bench-390x844", file: "bench", phone: PHONES[0] }],
};

const SITE = new URL("../dist/site/", import.meta.url);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
const LIMIT_SECONDS = 180;
const SCENE_SECONDS = 1;

/**
 * 画面を塗る命令を空にして、CPUで描くChromeでも速く回す。見るのは進み方と画面の部品で、町の絵は見ない。
 * あわせて、外へ送る口の呼び出しと、場面ごとの様子を控える。
 */
const WATCH = `(() => {
  for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) WebGL2RenderingContext.prototype[name] = () => {};
  const sent = (window.__sent = []);
  const spy = (owner, name) => {
    const original = owner[name];
    owner[name] = function (...values) {
      if (performance.getEntriesByName("ready").length) sent.push(name);
      return original.apply(this, values);
    };
  };
  spy(window, "fetch");
  spy(XMLHttpRequest.prototype, "send");
  spy(Navigator.prototype, "sendBeacon");
  spy(WebSocket.prototype, "send");
  const seen = (window.__scenes = {});
  requestAnimationFrame(function watch() {
    requestAnimationFrame(watch);
    const name = document.getElementById("bench-progress")?.textContent.match(/\\/\\d+ (\\S+)/)?.[1];
    if (!name || !window.game) return;
    if (document.getElementById("toast").getClientRects().length) window.__told = name;
    const car = game.cars[0].state;
    const scene = (seen[name] ??= { from: [car.x, car.z] });
    Object.assign(scene, {
      driving: game.driving, moved: Math.hypot(car.x - scene.from[0], car.z - scene.from[1]),
      night: game.night, weather: game.features.get("weather").weather, area: game.area.id,
      peeking: Boolean(game.features.get("mountain").busy), aloft: game.features.get("tower").aloft,
    });
  });
})()`;

/** 遊んだあとの端末にある記録。途中の依頼があると町が止まるので、それも入れる。 */
const SEED = `(() => {
  localStorage.clear();
  const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  put("chiikawa-town", { money: 1234, owned: ["rod"], done: {}, rank: 0 });
  put("chiikawa-town:quality", { level: 2, coarse: true, rule: 3, at: Date.now() });
  put("chiikawa-town:weather", { season: "autumn" });
  put("chiikawa-town:resume", { id: "x", title: "途中の依頼", area: "meadow" });
  localStorage.setItem("chiikawa-town-sound", "off");
})()`;
const RECORDS = "JSON.stringify(Object.entries(localStorage).sort())";

/** 画面の大きさ、中身が要る大きさ、表の位置と大きさ。 */
const SIZES = `(() => {
  const box = document.getElementById("bench-result");
  const { left, top, right, bottom } = document.getElementById("bench-page").getBoundingClientRect();
  return { screen: [innerWidth, innerHeight], scroll: [box.scrollWidth, box.scrollHeight], box: [box.clientWidth, box.clientHeight], page: [left, top, right, bottom].map(Math.round) };
})()`;
const fits = ({ screen, scroll, box, page }) => scroll[0] <= box[0] && scroll[1] <= box[1]
  && page[0] >= 0 && page[1] >= 0 && page[2] <= screen[0] && page[3] <= screen[1];

export default async function ({ appears, check, cmd, ev, ok, phone, wait }) {
  let asked = [];
  const server = createServer(async (request, response) => {
    const path = request.url.split("?")[0].slice(1) || "index.html";
    if (path === "favicon.ico") return response.writeHead(204).end();
    if (path === "seed") return response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html>");
    asked.push(path);
    const data = await readFile(new URL(path, SITE)).catch(() => null);
    if (!data) return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": TYPES[extname(path)], "Cache-Control": "no-store" }).end(data);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  try {
    await cmd("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
    await cmd("Page.navigate", { url: `${url}seed` });
    await appears("location.pathname === '/seed'", 10);
    await ev(SEED);
    const before = await ev(RECORDS);

    await cmd("Page.navigate", { url: `${url}#bench=on&benchseconds=${SCENE_SECONDS}` });
    const started = await appears("!!document.getElementById('bench-progress')", 60);
    check("開くと、測っている案内が出る", started);
    const askedBefore = asked.length;
    const finished = await appears("!!document.getElementById('bench-result')", LIMIT_SECONDS);
    check("操作しなくても、3分以内に結果の画面が出る", finished && await ev(`performance.now() < ${LIMIT_SECONDS * 1000}`));
    if (!finished) return;

    await ok("すべての場面が、表の1行ずつに並び、測れている", `(() => {
      const rows = [...document.querySelectorAll("#bench-result tr")].filter((row) => row.querySelector("td"));
      return rows.map((row) => row.cells[0].textContent).join() === ${JSON.stringify(SCENES.map((s) => s.name).join())}
        && rows.every((row) => Number(row.cells[2].textContent.replace("×", "")) > 0);
    })()`);
    await ok("画面の大きさ、描き方、開始の画質、起動の内訳が出る",
      "['390×844', 'WebGL', '開始の画質2', '起動', '取り寄せ'].every((word) => document.getElementById('bench-result').textContent.includes(word))");

    const scenes = await ev("window.__scenes");
    const night = SCENES.filter((s) => scenes[s.name] && (scenes[s.name].night > 0.5) !== Boolean(s.night)).map((s) => s.name);
    const area = SCENES.filter((s) => scenes[s.name]?.area !== s.area).map((s) => s.name);
    check("どの場面も、決めたエリアと昼夜で測る", !night.length && !area.length, `昼夜 ${night} / エリア ${area}`);
    check("運転中は、車に乗って走る", scenes["運転中"]?.driving === 0 && scenes["運転中"].moved > 1, JSON.stringify(scenes["運転中"]));
    check("雨の日と雪の日は、その天気になる", scenes["雨の日"]?.weather === "rain" && scenes["雪の日"]?.weather === "snow");
    check("望遠鏡の場面だけ、望遠鏡をのぞいている",
      SCENES.every((s) => !scenes[s.name] || scenes[s.name].peeking === Boolean(s.scope)));

    check("測っている間、町に着いた知らせなどが画面に出ない", !(await ev("window.__told ?? ''")), await ev("window.__told"));

    const [width, height] = phone;
    for (const [w, h] of [[width, height], [390, 664], [750, 330]]) {
      await cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: true });
      await wait(300);
      const sizes = await ev(SIZES);
      check(`${w}×${h}で、結果の全部がスクロールせずに収まる`, fits(sizes), JSON.stringify(sizes));
    }

    await ev("document.querySelector('#bench-result button').click()");
    check("「結果を写す」を押すと、写せたかどうかを知らせる",
      await appears("/写しました|画面写真を撮ってください/.test(document.querySelector('#bench-foot span').textContent)", 5));

    check("測る前と後で、保存の中身が変わらない", await ev(RECORDS) === before, await ev(RECORDS));
    check("測っている間に、通信がない", asked.length === askedBefore && (await ev("__sent.length")) === 0,
      `${asked.slice(askedBefore)} ${await ev("__sent")}`);

    await cmd("Page.navigate", { url: `${url}seed` });
    await appears("location.pathname === '/seed'", 10);
    await cmd("Page.navigate", { url: `${url}#bench=why&benchseconds=${SCENE_SECONDS}` });
    check("原因を切り分ける測定も、操作しなくても結果が出る", await appears("!!document.getElementById('bench-result')", LIMIT_SECONDS));
    const rows = await ev("[...document.querySelectorAll('#bench-result tr')].map((row) => [...row.cells].map((cell) => cell.textContent))");
    // 横に持つと表が2つに分かれ、見出しも2回出る
    const measured = rows.filter(([first]) => first !== rows[0][0]);
    const timeOf = (name, column) => Number(rows.find(([first]) => first === name)?.[rows[0].indexOf(column)]);
    check("すべての場面が表に並び、計算を抜いた場面は計算の時間がほぼ0になる",
      measured.length === WHY_SCENES.length && timeOf("草原・昼", "計算ms") > 0 && timeOf("草原・昼", "描くms") > 0
        // 混んだ機械では、何もしない呼び出しにも0.2msほどかかる
        && timeOf("草原・昼・計算なし", "計算ms") < timeOf("草原・昼", "計算ms") / 4, JSON.stringify(rows));

    await cmd("Page.navigate", { url: `${url}seed` });
    await appears("location.pathname === '/seed'", 10);
    // 草原の外側と展望台の組（wide）は、この組にすべて入っている
    await cmd("Page.navigate", { url: `${url}#bench=goal&benchseconds=${SCENE_SECONDS}` });
    check("速さの達成を確かめる測定も、操作しなくても結果が出る", await appears("!!document.getElementById('bench-result')", LIMIT_SECONDS));
    const seen = await ev("window.__scenes");
    check("どの町も、決めたエリアと昼夜で測り、展望台の場面だけ、上に昇っている",
      GOAL_SCENES.every((s) => seen[s.name]?.area === s.area && seen[s.name].aloft === Boolean(s.deck)
        && (seen[s.name].night > 0.5) === Boolean(s.night)), JSON.stringify(seen));
    await ok("すべての場面を測り終えている",
      "[...document.querySelectorAll('#bench-result tr')].filter((row) => row.querySelector('td')).length === " + GOAL_SCENES.length
        + " && !document.getElementById('bench-result').textContent.includes('未測定')");
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
