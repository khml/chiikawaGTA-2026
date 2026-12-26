// レースを画面なしのChromeで開いて操作し、結果と写真を残す。node e2e-race/check.mjs [写真のフォルダー]
// 町の確認（e2e/run.mjs）は町のページを開く前提なので、分けて持つ。
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { launch } from "./chrome.mjs";
import { scenarios } from "./scenarios.mjs";

const site = new URL("../dist/race-site/", import.meta.url);
const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, "http://localhost").pathname.slice(1) || "index.html";
    const body = await readFile(new URL(path, site));
    response.setHeader("content-type", path.endsWith(".js") ? "text/javascript; charset=utf-8" : path.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream");
    response.end(body);
  } catch {
    response.statusCode = 404;
    response.end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
let failed = 0;
for (const { name, hash = "#course=meadow", phone, run } of scenarios) {
  const page = await launch({ url: `http://127.0.0.1:${server.address().port}/${hash}`, phone });
  const check = (label, ok) => {
    console.log(`${ok ? "ok" : "NG"} ${name}: ${label}`);
    failed += ok ? 0 : 1;
  };
  try {
    await page.until("!!globalThis.race");
    await run({ ...page, check, shot: async (label) => shots && writeFileSync(`${shots}/${label}.png`, await page.picture()) });
    check("画面の失敗がない", page.errors.length === 0);
    if (page.errors.length) console.log(page.errors.slice(0, 3).join("\n"));
  } catch (error) {
    check(error.message, false);
    console.log(page.errors.slice(0, 3).join("\n"));
  }
  await page.close();
}
server.close();
process.exitCode = failed ? 1 : 0;
