import assert from "node:assert/strict";
import { once } from "node:events";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createGameServer } from "./server.mjs";

const remote = process.env.DUO_URL;
const server = remote ? null : await createGameServer(process.env.ROOM_KEY);
if (server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
}
const origin = remote ? new URL(remote).origin : "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const errors = [];
const shots = process.env.DUO_SHOTS;
async function snap(page, name) {
  if (shots) await page.screenshot({ path: join(shots, name + ".jpg"), quality: 88 });
}

async function driver(phone) {
  const context = await browser.newContext({
    hasTouch: phone,
    isMobile: phone,
    viewport: phone ? { width: 390, height: 844 } : { width: 1000, height: 640 },
    ignoreHTTPSErrors: origin.startsWith("https://localhost:"),
  });
  const page = await context.newPage();
  const frames = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", (socket) => {
    assert.equal(socket.url(), origin.replace(/^http/, "ws") + "/race");
    socket.on("framereceived", ({ payload }) => frames.push(JSON.parse(payload)));
  });
  return { page, frames };
}

async function checkLobbyConnection(invite, phone) {
  const { page: waiting } = await driver(false);
  await waiting.clock.install();
  const connecting = waiting.waitForEvent("websocket");
  await waiting.goto(invite);
  await waiting.waitForSelector("#ready");
  await phone.locator(".row.red span", { hasText: "準備中" }).waitFor();
  const connection = await connecting;
  const heartbeat = connection.waitForEvent("framereceived", (event) => JSON.parse(event.payload).type === "heartbeat");
  await waiting.clock.fastForward(8000);
  await heartbeat;
  await waiting.clock.fastForward(18000);
  assert.ok(await waiting.isVisible("#ready"), "生存通知があれば25秒を過ぎても部屋で待てる");

  // サーバー側では時間を進めず、端末だけが切断通知も生存通知も受けない時間を作る。
  await waiting.clock.fastForward(26000);
  await waiting.waitForSelector("#retry");
  await phone.getByText(/相手が退出しました/).waitFor();
  await waiting.click("#retry");
  await waiting.waitForSelector("#ready");
  await phone.locator(".row.red span", { hasText: "準備中" }).waitFor();
}

try {
  const a = await driver(false), b = await driver(true);
  const pc = a.page, phone = b.page;
  await pc.goto(origin);
  await snap(pc, "home");
  await pc.click("#create");
  if (process.env.ROOM_KEY) {
    await pc.fill("#creationKey", process.env.ROOM_KEY);
    await pc.click('#unlock [type="submit"]');
  }
  await pc.waitForSelector("#url");
  const invite = await pc.inputValue("#url");
  assert.equal(invite, pc.url());
  assert.match(invite, /\/#[-\w]{16}$/);
  await phone.goto(invite);
  await phone.waitForSelector("#ready");
  await pc.getByText("ブルー", { exact: true }).waitFor();
  assert.match(await phone.innerText(".row.blue"), /自分/);
  assert.match(await pc.innerText(".row.red"), /自分/);
  await snap(phone, "joined");
  await pc.click("#ready");
  await phone.locator(".row.red .ok").waitFor();
  assert.ok(await pc.isVisible("#room"));
  await phone.tap("#ready");
  await Promise.all([pc, phone].map((p) => p.waitForSelector("#hud")));
  await pc.keyboard.down("ArrowDown");
  const [red, blue] = await pc.locator("#map circle").evaluateAll((dots) => dots.map((d) => Number(d.getAttribute("cx"))));
  assert.ok(blue < red, "スタート時、画面左の青いカートは地図でも赤の左");
  await snap(phone, "grid");
  await phone.waitForFunction(() => Number(document.getElementById("speed").innerText) > 7);
  assert.equal(await pc.innerText("#speed"), "0");
  await pc.keyboard.up("ArrowDown");
  const cdp = await phone.context().newCDPSession(phone);
  const box = await phone.locator('[data-control="brake"]').boundingBox();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart",
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
  await phone.waitForFunction(() => document.getElementById("speed").innerText === "0");
  await pc.waitForFunction(() => Number(document.getElementById("speed").innerText) > 5);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await phone.waitForFunction(() => Number(document.getElementById("speed").innerText) > 12);
  await snap(pc, "race");
  await snap(phone, "touch");
  console.log("2人が同じ招待で接続し、PCとタッチで別々に減速");
  for (const p of [pc, phone]) await p.getByText("再戦する").waitFor({ timeout: 110000 });
  const heat = (frames) => frames.filter((s) => s.phase === "racing");
  const sameTime = new Map(heat(b.frames).map((s) => [s.time, s]));
  assert.equal(heat(a.frames).length, sameTime.size);
  for (const s of heat(a.frames)) assert.deepEqual(sameTime.get(s.time), s);
  for (const i of [0, 1]) {
    const laps = new Set(heat(a.frames).map((s) => s.racers[i].lap));
    assert.deepEqual([...laps], [1, 2, 3]);
  }
  const times = (p) => p.locator(".row span").allTextContents();
  assert.deepEqual(await times(pc), await times(phone));
  assert.ok((await times(pc)).every((text) => /位\s+\d+:/.test(text)));
  assert.deepEqual(await pc.locator("#map circle").evaluateAll((dots) => dots.map((d) => d.getAttribute("cx"))),
    await phone.locator("#map circle").evaluateAll((dots) => dots.map((d) => d.getAttribute("cx"))));
  console.log(sameTime.size, "回の走行状態と3周の結果が一致", await times(pc));
  await snap(pc, "result");
  await pc.click("#ready");
  await phone.tap("#ready");
  await Promise.all([pc, phone].map((p) => p.waitForSelector("#hud")));
  await phone.tap("#exitRace");
  await phone.tap("#exitDialog .leave");
  await pc.getByText(/相手が退出しました/).waitFor();
  assert.equal(await pc.inputValue("#url"), invite);
  await phone.tap("#openJoin");
  await phone.fill("#link", invite);
  await phone.tap('#joinForm [type="submit"]');
  await phone.waitForSelector("#ready");
  await pc.locator(".row.blue span", { hasText: "準備中" }).waitFor();
  await pc.click("#ready");
  await phone.tap("#ready");
  await Promise.all([pc, phone].map((p) => p.waitForSelector("#hud")));
  await pc.close();
  await phone.getByText(/相手が退出しました/).waitFor();
  console.log("再戦、途中退出、同じリンクでの再参加と再スタートを確認");

  await checkLobbyConnection(invite, phone);
  assert.deepEqual(errors, []);
  console.log("待機中の通信断検出と再接続を確認");
} finally {
  await browser.close();
  server?.close();
}
