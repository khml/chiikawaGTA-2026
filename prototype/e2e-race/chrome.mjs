// 1つの画面を開くだけの、Chromeとのやり取り。
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../needs.mjs";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function launch({ url, phone, intercept, beforeLoad }) {
  const file = findChrome();
  if (!file) throw new Error("Chromeが見つかりません。環境変数 CHROME で指定してください");
  const chrome = spawn(file, ["--remote-debugging-port=0", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--window-size=960,540", `--user-data-dir=${mkdtempSync(join(tmpdir(), "race-e2e-"))}`, "about:blank"]);
  const endpoint = await new Promise((resolve, reject) => {
    let log = "";
    chrome.stderr.on("data", (data) => {
      const match = (log += data).match(/ws:\S+/);
      if (match) resolve(match[0]);
    });
    chrome.on("exit", () => reject(new Error(log)));
  });
  const socket = new WebSocket(endpoint);
  await new Promise((done) => (socket.onopen = done));
  let id = 0, session;
  const waiting = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method === "Fetch.requestPaused") {
      const { requestId, request } = message.params;
      const response = intercept(request.url);
      cmd("Fetch.fulfillRequest", { requestId, ...response }).catch((error) => errors.push(error.message));
    } else if (message.method === "Runtime.exceptionThrown" || (message.method === "Runtime.consoleAPICalled" && message.params.type === "error")) {
      errors.push(JSON.stringify(message.params).slice(0, 400));
    }
  };
  const cmd = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId: session }));
  });
  const { targetInfos } = await cmd("Target.getTargets");
  ({ sessionId: session } = await cmd("Target.attachToTarget", { targetId: targetInfos.find((t) => t.type === "page").targetId, flatten: true }));
  await cmd("Runtime.enable");
  if (phone) {
    const [width, height] = phone;
    await cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
    await cmd("Emulation.setTouchEmulationEnabled", { enabled: true });
  }
  if (intercept) await cmd("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  if (beforeLoad) {
    await cmd("Page.enable");
    await cmd("Page.addScriptToEvaluateOnNewDocument", { source: beforeLoad });
  }
  await cmd("Page.navigate", { url });
  const ev = async (expression) => {
    const { result, exceptionDetails } = await cmd("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? expression);
    return result.value;
  };
  return {
    cmd, ev, errors, wait,
    async until(expression, seconds = 60) {
      for (let i = 0; i < seconds * 5; i++) {
        if (await ev(expression).catch(() => false)) return;
        await wait(200);
      }
      throw new Error(`時間切れ: ${expression}`);
    },
    async picture() {
      return Buffer.from((await cmd("Page.captureScreenshot", { format: "png" })).data, "base64");
    },
    async touch(points) {
      await cmd("Input.dispatchTouchEvent", { type: points.length ? "touchStart" : "touchEnd", touchPoints: points });
    },
    async close() {
      chrome.kill();
    },
  };
}
