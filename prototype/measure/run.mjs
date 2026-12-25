// 2つの版を、スマートフォンに近い条件で交互に開き、起動と1コマの重さを比べる。
// 画面を塗る時間は、GPUのない環境では実機とまったく違うので測らない。
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { cpus, loadavg } from "node:os";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { runSuite } from "../e2e/browser.mjs";
import { TICK_SECONDS } from "../src/ticks.ts";
import { stopIfMissing } from "../needs.mjs";
import { confirm, incomparable, judge, LIMITS, spread } from "./judge.ts";
import { PLANS } from "../src/bench-plan.ts";
import { forecast, PHONE, VERSION } from "./phone.ts";

const SCREEN = [402, 690];
/** 起動の間だけ、手元の処理を遅くする倍率。決め方は docs/performance.md の「手元で重さを測る」。 */
const RATE = 1.2;
const BYTES_PER_SECOND = 10_000_000 / 8;
const DELAY_MILLISECONDS = 40;
// 実機で落ち着いた段階。固定しないと、混んだときに影や雨の粒が減り、軽くなったように見える
const QUALITY = 3;
// 町を描いたコマと、起動の途中で顔の絵などを描いただけのコマを分ける数
const TOWN_DRAWS = 100;
const START_SECONDS = 90;
const CHUNKS = 40;
// これを超えて奪われたVMでは、同じ版どうしでも「軽くなった」と出た
const MOST_STOLEN = 0.2;
const CHUNK_FRAMES = 4;
// 1回にまとめて進める刻みの数。少ないと、間を空けて進む遊び（src/features.ts の every）が、毎回の最後に進んで、軽くならない
const TICKS = 16;
// 1刻みに届かず、測る間に全部足しても届かない長さ
const SLIGHT_MILLISECONDS = 0.001;
const NIGHT_TIME = 300;
const DISTANCE = 7;
const PITCH = 0.32;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };

const { values: options } = parseArgs({ options: {
  base: { type: "string" }, site: { type: "string", default: fileURLToPath(new URL("../dist/site", import.meta.url)) },
  set: { type: "string", default: "on" }, times: { type: "string", default: "7" }, rate: { type: "string", default: String(RATE) }, only: { type: "string" },
  boot: { type: "boolean", default: false }, phone: { type: "boolean", default: false }, force: { type: "boolean", default: false },
  out: { type: "string", default: fileURLToPath(new URL("../measure-results", import.meta.url)) },
} });

/**
 * 描く命令を数えるだけにし、乱数をそろえ、町を描いた最初の1コマが終わった時刻を残す。
 * __ahead は、描くコマに渡す時刻を進めるミリ秒。同じ時刻のままだと、ゲームは止まった町を描くために計算を1回行い、描く時間に混ざる。
 */
const PREPARE = `(() => {
  let seed = 1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let draws = 0;
  for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) WebGL2RenderingContext.prototype[name] = () => { draws++; };
  const request = window.requestAnimationFrame;
  window.__ahead = 0;
  window.requestAnimationFrame = (callback) => request((now) => {
    const before = draws;
    callback(now + window.__ahead);
    if (draws - before > ${TOWN_DRAWS}) window.__shown ??= performance.now();
  });
})()`;

const busy = () => loadavg()[0] > cpus().length / 2;
/** 測っている間は、この計測のChromeだけで負荷がCPUの数の4分の3になるので、始める前と同じ線では必ず引っかかる。 */
const overloaded = () => loadavg()[0] > cpus().length * 1.25;

/** 遅いほうの区切りは、割り込まれた分を含む。いちばん速い1つだけだと、たまたま仕事の少ない区切りで決まる。 */
const undisturbed = (times) => [...times].sort((a, b) => a - b)[Math.floor(times.length / 5)];

/** VMが、ほかのVMにCPUを譲って止まっていた秒数の合計。負荷平均には出ないが、測る時間はその分延びる。 */
function stolenSeconds() {
  if (!existsSync("/proc/stat")) return 0;
  return Number(readFileSync("/proc/stat", "utf8").split("\n")[0].split(/\s+/)[8]) / 100;
}

async function serve(folder) {
  const packed = new Map();
  const server = createServer(async (request, response) => {
    const path = request.url.split(/[?#]/)[0].slice(1) || "index.html";
    if (!packed.has(path)) packed.set(path, await readFile(resolve(folder, path)).then((data) => gzipSync(data, { level: 9 }), () => null));
    const data = packed.get(path);
    if (!data) return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Content-Encoding": "gzip", "Cache-Control": "no-store" }).end(data);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

async function boot({ cmd, ev, wait }, url) {
  // 前の画面の片付けを、次の起動に混ぜない
  await cmd("Page.navigate", { url: "about:blank" });
  await cmd("HeapProfiler.collectGarbage");
  await wait(500);
  await cmd("Emulation.setCPUThrottlingRate", { rate: Number(options.rate) });
  await cmd("Page.navigate", { url });
  const until = Date.now() + START_SECONDS * 1000;
  while (!(await ev("!!(window.game && window.__shown)").catch(() => false))) {
    if (Date.now() > until) throw new Error("起動しません");
    await wait(200);
  }
  await cmd("Emulation.setCPUThrottlingRate", { rate: 1 });
  // 物理エンジンは町を組み立てながら待つので、取り寄せの時間に数えない
  const [arrived, shown] = await ev(`[Math.max(...performance.getEntriesByType("resource").filter(({ name }) => name.endsWith(".glb")).map((e) => e.responseEnd)), window.__shown]`);
  return { "起動": shown, "起動のうち取り寄せ": arrived, "起動のうち組み立て": shown - arrived };
}

/** 場面で使う町と望遠鏡が、いま開いている版にあるか。 */
const stageOf = ({ ev }, { area, at, scope }) => ev(`(() => {
  const { center } = game.areas.find(({ id }) => id === "${area}") ?? {};
  const [x, z] = ${JSON.stringify(at ?? [0, 0])};
  return { center: center ? { x: center.x, z: center.z } : null, scope: ${Boolean(scope)} && Boolean(game.features.get("mountain")?.target({ x, z, indoors: false })) };
})()`);

async function enter({ ev, adv, tap, down }, { area, at, look, yaw, scope, night, sky, season = "summer", driving }) {
  await ev(`(() => {
    const mountain = game.features.get("mountain");
    mountain?.close?.();
    const area = game.areas.find(({ id }) => id === "${area}");
    const road = area.roads[0].points;
    const [x, z] = ${JSON.stringify(at ?? null)} ?? [road[20].x, road[20].z];
    const [tx, tz] = ${JSON.stringify(look ?? null)} ?? [area.center.x, area.center.z];
    const weather = game.features.get("weather");
    weather.choose("${season}");
    weather.set("${sky ?? "sunny"}");
    game.clock.set(${night ? NIGHT_TIME : 0});
    game.characters.forEach((c, i) => c.position.set(x + (i % 2) * 0.9, 0, z + (i >> 1) * 0.9));
    Object.assign(game.view, { yaw: ${yaw ?? null} ?? Math.atan2(x - tx, z - tz), pitch: ${PITCH}, distance: ${DISTANCE}, target: null });
    if (${Boolean(scope)}) mountain.target({ x, z, indoors: false }).use();
    if (${Boolean(driving)}) {
      const heading = Math.atan2(road[21].x - road[20].x, road[21].z - road[20].z);
      Object.assign(game.cars[0].state, { x: road[20].x, z: road[20].z, heading, speed: 0, steer: 0 });
      game.characters[game.active].position.set(road[20].x + Math.cos(heading) * 1.4, 0, road[20].z - Math.sin(heading) * 1.4);
    }
  })()`);
  await adv(0.5);
  if (driving) {
    await tap("KeyE", "e");
    await adv(0.8);
    if ((await ev("game.driving")) !== 0) throw new Error("車に乗れません");
    await down("KeyW", "w");
  }
}

async function look(browser, scene) {
  const { cmd, ev, draw, tap, down, up, adv } = browser;
  await enter(browser, scene);
  // 近づいて初めて作る物を、測る前に作らせる
  for (let i = 0; i < 3; i++) await draw();
  await cmd("HeapProfiler.collectGarbage");
  const { ticks, draws, calls, triangles } = await ev(`(() => {
    const ticks = [];
    const draws = [];
    let calls = 0;
    let triangles = 0;
    for (let c = 0; c < ${CHUNKS}; c++) {
      const start = performance.now();
      game.advance(${TICKS * TICK_SECONDS});
      ticks.push((performance.now() - start) / ${TICKS});
      let drawing = 0;
      for (let i = 0; i < ${CHUNK_FRAMES}; i++) {
        const stepped = performance.now();
        __ahead += ${SLIGHT_MILLISECONDS};
        __frame();
        drawing += performance.now() - stepped;
        calls += game.drawn.calls;
        triangles += game.drawn.triangles;
      }
      draws.push(drawing / ${CHUNK_FRAMES});
    }
    return { ticks, draws, calls: calls / ${CHUNKS * CHUNK_FRAMES}, triangles: triangles / ${CHUNKS * CHUNK_FRAMES} };
  })()`);
  if (scene.driving) {
    await up("KeyW", "w");
    await down("Space", " ");
    await adv(1.5);
    await up("Space", " ");
    await tap("KeyE", "e");
    await adv(0.5);
  }
  return { [`${scene.name} 計算`]: undisturbed(ticks), [`${scene.name} 描く指示`]: undisturbed(draws), [`${scene.name} 描く回数`]: calls, [`${scene.name} 三角形`]: triangles };
}

async function measure(url, scenes) {
  const values = {};
  const stages = {};
  const { results } = await runSuite(async (browser) => {
    const { cmd, ev } = browser;
    await cmd("Network.enable");
    await cmd("Network.setCacheDisabled", { cacheDisabled: true });
    await cmd("Network.emulateNetworkConditions", { offline: false, latency: DELAY_MILLISECONDS, downloadThroughput: BYTES_PER_SECOND, uploadThroughput: BYTES_PER_SECOND });
    await cmd("Page.addScriptToEvaluateOnNewDocument", { source: PREPARE });
    Object.assign(values, await boot(browser, url));
    await ev(`window.__render = false; game.quality.pin(${QUALITY}); game.advance(0.1)`);
    for (const scene of scenes) {
      const stage = stages[scene.name] = await stageOf(browser, scene);
      if (stage.center && (stage.scope || !scene.scope)) Object.assign(values, await look(browser, scene));
    }
  }, { page: url, phone: SCREEN });
  const failed = results.filter(({ passed }) => !passed);
  return { values, failed, stages };
}

const kindOf = (name) => (/描く回数|三角形/.test(name) ? "count" : "time");
const show = (name, value) => (/起動/.test(name) ? `${(value / 1000).toFixed(2)}秒` : /計算|描く指示/.test(name) ? `${value.toFixed(2)}ms` : /三角形/.test(name) ? `${(value / 10_000).toFixed(1)}万` : `${value.toFixed(0)}回`);

async function main() {
  if (!options.base) throw new Error("--base に、比べる版の dist/site を指定してください");
  for (const folder of [options.base, options.site]) if (!existsSync(resolve(folder, "index.html"))) throw new Error(`${folder} に index.html がありません`);
  stopIfMissing({ browser: true });
  if (busy() && !options.force) throw new Error(`負荷平均が${loadavg()[0].toFixed(1)}で、正しく測れません。空いたVMで測るか、--force を付けてください`);
  if (!Object.hasOwn(PLANS, options.set)) throw new Error(`--set は ${Object.keys(PLANS).join("、")} のどれかにしてください`);
  const scenes = options.boot ? [] : PLANS[options.set].scenes.filter(({ name }) => !options.only || new RegExp(options.only).test(name));
  const versions = [await serve(options.base), await serve(options.site)];
  const errors = [];
  const stages = [{}, {}];
  let crowded = false;
  const before = { at: Date.now(), stolen: stolenSeconds() };
  const take = async (chosen) => {
    const taken = [[], []];
    for (let pair = 0; pair < Number(options.times); pair++) {
      // 先に測る版が得をしないよう、対ごとに入れ替える
      for (const side of pair % 2 ? [1, 0] : [0, 1]) {
        const { values, failed, stages: found } = await measure(versions[side].url, chosen);
        taken[side].push(values);
        Object.assign(stages[side], found);
        errors.push(...failed.map(({ name, detail }) => `${side ? "いまの版" : "比べる版"} ${pair + 1}回目: ${name} ${detail}`));
      }
      crowded ||= overloaded();
      console.log(`${pair + 1}/${options.times} 起動 ${taken.map((side) => show("起動", side.at(-1)["起動"] ?? NaN)).join(" → ")}`);
    }
    return taken;
  };
  const pairsOf = (taken, name) => taken.map((side) => side.map((values) => values[name] ?? NaN));
  const taken = await take(scenes);
  const apart = scenes.flatMap((scene) => {
    const [base, now] = stages.map((side) => side[scene.name]);
    const reason = base && now && incomparable(scene, base, now);
    return reason ? [{ name: scene.name, reason }] : [];
  });
  const matched = (name) => !apart.some((scene) => name.startsWith(`${scene.name} `));
  const rows = [...new Set(taken.flat().flatMap(Object.keys))].filter(matched).map((name) => {
    const [base, now] = pairsOf(taken, name);
    return { name, ...judge(base, now, LIMITS[kindOf(name)]), spread: spread(base, now) };
  });
  // 数は同じ版ならほとんど揺れないので、測り直さない
  const doubtful = rows.filter(({ name, verdict }) => kindOf(name) === "time" && ["重くなった", "軽くなった"].includes(verdict));
  let retaken = null;
  if (doubtful.length) {
    console.log(`差が出たので測り直す: ${doubtful.map(({ name, ratio }) => `${name} ${ratio.toFixed(2)}倍`).join("、")}`);
    retaken = await take(scenes.filter((scene) => doubtful.some(({ name }) => name.startsWith(`${scene.name} `))));
    for (const row of doubtful) {
      const [base, now] = pairsOf(retaken, row.name);
      Object.assign(row, { first: { ratio: row.ratio, verdict: row.verdict } }, confirm(row, base, now, LIMITS.time), { spread: spread(base, now) });
    }
  }
  versions.forEach(({ close }) => close());
  const stolen = (stolenSeconds() - before.stolen) / ((Date.now() - before.at) / 1000);

  for (const { name, base, now, ratio, verdict, spread: wobble } of rows) {
    console.log(`${verdict}\t${name}\t${show(name, base)} → ${show(name, now)}（${ratio.toFixed(2)}倍、揺れ${(wobble * 100).toFixed(1)}%）`);
  }
  apart.forEach(({ name, reason }) => console.log(`比べられない\t${name}\t${reason}`));
  if (options.phone) {
    console.log(`実機での見込み（比べる版が ${VERSION} のときだけ正しい。計算の刻みの長さは変わらないものとする）`);
    for (const [scene, load] of Object.entries(PHONE)) {
      const [tick, draw] = ["計算", "描く指示"].map((part) => rows.find(({ name }) => name === `${scene} ${part}`)?.ratio ?? NaN);
      if (tick && draw) console.log(`${scene}\t${forecast(load, 1, 1).toFixed(0)}fps → ${forecast(load, tick, draw).toFixed(0)}fps`);
    }
  }
  const count = (verdict) => rows.filter((row) => row.verdict === verdict).length;
  console.log(["重くなった", "軽くなった", "変わらない", "測れなかった"].map((verdict) => `${verdict} ${count(verdict)}`).join("、") + `、比べられない ${apart.length}場面　画質の段階${QUALITY}、起動の間の遅さ${options.rate}倍、負荷平均${loadavg()[0].toFixed(1)}、ほかのVMに奪われたCPU ${stolen.toFixed(2)}コア分`);
  errors.forEach((error) => console.log(error));
  if (crowded) console.log("途中で負荷が高くなったので、測り直してください");
  if (stolen > MOST_STOLEN) console.log("ほかのVMにCPUを奪われていて、時間は当てになりません。描く回数と三角形だけを見てください");
  await mkdir(options.out, { recursive: true });
  const file = resolve(options.out, `${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await writeFile(file, JSON.stringify({ ...options, quality: QUALITY, crowded, stolen, rows, apart, taken, retaken, errors }, null, 1));
  console.log(file);
  if (count("重くなった")) process.exitCode = 1;
  // 比べられない場面は、測り直しても同じなので、残りの結果を生かす
  const nothing = scenes.length > 0 && apart.length === scenes.length;
  if (nothing || count("測れなかった") || errors.length || crowded || stolen > MOST_STOLEN) process.exitCode = 2;
}

await main().catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
