// 画面なしのChromeでゲームを開き、実際のキーやタッチを送って確かめるための土台。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../needs.mjs";
import { createActions } from "./actions.mjs";

// 画面なしのChromeではWebGPUが使えず、WebGLで描く。そのお知らせは不具合ではない
const EXPECTED = /WebGPU is not available, running under WebGL2 backend/;

const LOAD_TRIES = 60;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 同じマシンで動かすブラウザの数を、別の作業場所で実行中の分も合わせて抑える。
 * 描画をCPUで行うので、増やすと互いに遅くなり、時間切れで誤った失敗になる。
 * 既定はCPU 4つの開発機に合わせた数。CPUの多いマシンでは E2E_SLOTS で増やす。
 */
export const SLOTS = Number(process.env.E2E_SLOTS) || 2;
async function takeSlot() {
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      const file = join(tmpdir(), `chiikawa-e2e-slot-${i}`);
      try {
        writeFileSync(file, String(process.pid), { flag: "wx" });
        return () => rmSync(file, { force: true });
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
      // 途中で止められた実行が残した印は、持ち主がいなければ外す
      try {
        process.kill(Number(readFileSync(file, "utf8")) || process.pid, 0);
      } catch {
        rmSync(file, { force: true });
      }
    }
    await wait(300);
  }
}

// GPUのない環境では1コマの描画に1秒近くかかる。描画を止め、時間だけを game.advance で進める。
// __frame は1コマだけ描く。前のコマと同じ時刻を渡すのは、描くかどうかでゲームの時間がずれ、合否が変わるのを防ぐため
const PAUSABLE_RENDERING = `(() => {
  const request = requestAnimationFrame.bind(window);
  let waiting = [];
  let last = 0;
  window.__render = true;
  // 起動の間の絵は誰も見ないのに、描く仕事が何秒分もたまり、次の操作や開き直しを待たせる。
  // 配る版の確認（http）では本物の起動のまま描く。ここで止めると、コマが進むのを待つ速さの測定が終わらない
  if (location.protocol === "file:") {
    // 外から止めるのを待つと、その間に重いコマをいくつも描き、起動が何倍も長くなる
    let game;
    Object.defineProperty(window, "game", { configurable: true, get: () => game, set: (made) => { game = made; window.__render = false; } });
    const { prototype } = WebGL2RenderingContext;
    for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const draw = prototype[name];
      prototype[name] = function (...args) { if (game) draw.apply(this, args); };
    }
  }
  window.requestAnimationFrame = (callback) => {
    if (!window.__render) return waiting.push(callback);
    return request((now) => {
      // 止める前に予約されたコマも止める。描くと、ゲームの時間が余分に進む
      if (!window.__render) return waiting.push(callback);
      callback((last = now));
    });
  };
  const take = () => waiting.splice(0);
  window.__resume = () => {
    window.__render = true;
    // 再開したコマは、届く前に止められても1回は描く。描かないと、前の画面の色を測ってしまう
    take().forEach((callback) => request((now) => callback((last = now))));
  };
  window.__frame = () => {
    const callbacks = take();
    callbacks.forEach((callback) => callback(last));
    return callbacks.length > 0;
  };
})()`;

// 画面の切り替えの途中が写らないよう、終わりのある動きを最後まで進める
const FINISH_TRANSITIONS = `document.getAnimations()
  .filter((animation) => Number.isFinite(animation.effect.getComputedTiming().endTime))
  .forEach((animation) => animation.finish())`;

/** ゲームを開いて suite を実行し、確認の結果と、順番待ちを除いた秒数を返す。phone は [幅, 高さ]。brief なら、確認は表示と操作までで終える。shots がなければ写真を撮らない。profile を渡すと、遊んだ記録をそのフォルダーに残す。 */
export async function runSuite(suite, { page, shots, phone, brief = false, profile: kept }) {
  if (shots) mkdirSync(shots, { recursive: true });
  const release = await takeSlot();
  const start = Date.now();
  const profile = kept ?? mkdtempSync(join(tmpdir(), "chiikawa-e2e-"));
  const file = findChrome();
  if (!file) throw new Error("Chromeが見つかりません。環境変数 CHROME に実行ファイルの場所を指定してください");
  const chrome = spawn(file, [
    "--remote-debugging-port=0",
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    // GPUのない環境では、進めるたびに描き直す地図が、CPUの4分の3を使ってしまう
    "--disable-accelerated-2d-canvas",
    "--window-size=800,500",
    `--user-data-dir=${profile}`,
    "about:blank",
  ]);
  // 起動できなかったときは exit が来ない
  const closed = new Promise((resolve) => chrome.on("exit", resolve).on("error", resolve));
  const results = [];
  try {
    const url = await new Promise((resolve, reject) => {
      let log = "";
      chrome.stderr.on("data", (data) => {
        log += data;
        const match = log.match(/ws:\S+/);
        if (match) resolve(match[0]);
      });
      chrome.on("error", reject);
      chrome.on("exit", () => reject(new Error(log)));
    });
    const socket = new WebSocket(url);
    await new Promise((resolve) => (socket.onopen = resolve));

    let id = 0;
    let sessionId;
    const waiting = new Map();
    const errors = [];
    socket.onmessage = ({ data }) => {
      const { id: answered, result, error, method, params } = JSON.parse(data);
      if (answered) {
        const { resolve, reject } = waiting.get(answered);
        waiting.delete(answered);
        if (error) reject(new Error(error.message));
        else resolve(result);
      } else if (
        method === "Runtime.exceptionThrown" ||
        (method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(params.type) && !EXPECTED.test(params.args[0]?.value)) ||
        (method === "Log.entryAdded" && params.entry.level === "error")
      )
        errors.push(JSON.stringify(params).slice(0, 300));
    };
    // ブラウザが途中で落ちると返事が来ない。待っている操作を失敗にしないと、確認が終わらなくなる
    const lost = new Error("ブラウザが途中で終わりました");
    socket.onclose = () => waiting.forEach(({ reject }) => reject(lost));
    const cmd = (method, params = {}) =>
      new Promise((resolve, reject) => {
        if (socket.readyState !== WebSocket.OPEN) return reject(lost);
        waiting.set(++id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      });
    const ev = async (expression) => {
      const { result, exceptionDetails } = await cmd("Runtime.evaluate", { expression, returnByValue: true });
      if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description}\n${expression.slice(0, 200)}`);
      return result.value;
    };
    const opened = async () => {
      for (let i = 0; !(await ev("!!window.game")); i++) {
        if (i === LOAD_TRIES) throw new Error("ゲームが起動しません");
        await wait(250);
      }
      // 描画を止める早さによっては1コマも進んでおらず、開始地点の外にいたことが記録されていない
      // 遊び始めたあとに作る景色も、確かめる物がそろうよう、待たずに作り終える
      await ev("window.__render = false; game.prepareAll(); game.advance(0.1)");
    };

    const { targetId } = await cmd("Target.createTarget", { url: "about:blank" });
    ({ sessionId } = await cmd("Target.attachToTarget", { targetId, flatten: true }));
    for (const domain of ["Runtime", "Log", "Page"]) await cmd(`${domain}.enable`);
    if (phone) {
      const [width, height] = phone;
      await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
      await cmd("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    }
    await cmd("Page.addScriptToEvaluateOnNewDocument", { source: PAUSABLE_RENDERING });
    await cmd("Page.navigate", { url: page });
    await opened();

    const check = (name, passed, detail = "") => results.push({ name, passed: Boolean(passed), detail });
    const key = (type, code, text = code) => cmd("Input.dispatchKeyEvent", { type, code, key: text });
    const down = (code, text) => key("keyDown", code, text);
    const up = (code, text) => key("keyUp", code, text);
    const draw = async () => {
      // 止めた直後は、予約されたコマがまだ手元に来ていない。空振りを描いたことにすると、古い数で合格してしまう
      for (let i = 0; !(await ev("__frame()")); i++) {
        if (i === LOAD_TRIES) throw new Error("描画できません");
        await wait(250);
      }
    };
    const tools = {
      photos: Boolean(shots),
      cmd,
      ev,
      check,
      down,
      up,
      phone,
      brief,
      wait,
      ok: async (name, expression) => check(name, await ev(expression)),
      tap: async (code, text) => {
        await down(code, text);
        await up(code, text);
      },
      /** ゲームの中の時間を進める。 */
      adv: (seconds) => ev(`game.advance(${seconds})`),
      /** 操作中のキャラを置く。 */
      go: (x, z) => ev(`game.characters[game.active].position.set(${x}, 0, ${z})`),
      /** 1台目の車を、止まった状態で置く。 */
      put: (x, z, heading) =>
        ev(`Object.assign(game.cars[0].state, { x: ${x}, z: ${z}, heading: ${heading}, speed: 0, steer: 0 })`),
      together: () => ev("game.together || document.getElementById('gather').click()"),
      reload: async () => {
        await cmd("Page.reload");
        await wait(1000);
        await opened();
      },
      middleOf: (selector, index = 0) =>
        ev(`(() => {
        const box = document.querySelectorAll(${JSON.stringify(selector)})[${index}].getBoundingClientRect();
        return [box.left + box.width / 2, box.top + box.height / 2];
      })()`),
      /** 合否に描画が要る確認のために、写真を撮らない設定でも1コマ描く。 */
      draw,
      /** 写真を撮らない設定では、画面上の位置の計算に使うカメラの向きだけを合わせる。 */
      shot: async (name) => {
        if (!shots) return ev("game.camera.updateMatrixWorld()");
        await ev(FINISH_TRANSITIONS);
        await draw();
        const { data } = await cmd("Page.captureScreenshot");
        writeFileSync(join(shots, `${name}.png`), Buffer.from(data, "base64"));
      },
    };
    await suite({ ...tools, ...createActions(tools) });
    check("ブラウザのエラーや警告が出ない", errors.length === 0, errors.join("\n"));
  } catch (error) {
    results.push({ name: "最後まで実行できる", passed: false, detail: error.stack });
  } finally {
    chrome.kill();
    await closed;
    release();
    if (!kept) rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { results, seconds: Math.round((Date.now() - start) / 1000) };
}
