// レースの4コースの、手元で測れる重さ。コマ数は機器で決まるので、実機では race.html#bench を開いて測る。
// node measure/race.mjs （先に npm run build）
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { launch } from "../e2e-race/chrome.mjs";

const site = new URL("../dist/race-site/", import.meta.url);
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://localhost").pathname.slice(1) || "index.html";
  try {
    const body = await readFile(new URL(path, site));
    response.setHeader("content-type", path.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8");
    response.end(body);
  } catch {
    response.statusCode = 404;
    response.end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
for (const id of ["meadow", "beach", "forest", "snow"]) {
  const page = await launch({ url: `http://127.0.0.1:${server.address().port}/#course=${id}`, phone: [844, 390] });
  await page.until("!!globalThis.race");
  const ready = await page.ev("performance.now()");
  const spent = await page.ev(`(() => {
    race.advance(5, { steer: 0 }, true);
    const start = performance.now();
    for (let i = 0; i < 20; i++) race.advance(1 / 60, { steer: 0 }, true);
    return (performance.now() - start) / 20;
  })()`);
  console.log(`${id}: 読み込みから走れるまで ${(ready / 1000).toFixed(1)}秒、1コマの計算と描く指示 ${spent.toFixed(1)}ms`);
  await page.close();
}
server.close();
