import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { attachRooms } from "./rooms.mjs";

export async function createGameServer(creationKey = "", trustProxy = false) {
  const bundle = await build({
    absWorkingDir: import.meta.dirname,
    entryPoints: ["client.mjs"],
    bundle: true,
    minify: true,
    target: "es2022",
    write: false,
  });
  const files = new Map([
    ["/", ["text/html", await readFile(new URL("index.html", import.meta.url))]],
    ["/style.css", ["text/css", await readFile(new URL("style.css", import.meta.url))]],
    ["/game.js", ["text/javascript", bundle.outputFiles[0].contents]],
  ]);
  const server = createServer((req, res) => {
    const file = files.get(req.url.split("?")[0]);
    if (!file || !["GET", "HEAD"].includes(req.method)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": file[0] + "; charset=utf-8",
      "Content-Length": file[1].byteLength,
      "Cache-Control": "no-cache",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(file[1]);
  });
  attachRooms(server, creationKey, trustProxy);
  return server;
}

if (process.argv[1] === import.meta.filename) {
  const host = process.env.HOST ?? "127.0.0.1";
  if (!["127.0.0.1", "::1", "localhost"].includes(host) && !process.env.ROOM_KEY) {
    throw new Error("外部から接続できるアドレスで起動するときは ROOM_KEY が必要です。");
  }
  const server = await createGameServer(process.env.ROOM_KEY, process.env.TRUST_DUO_PROXY === "1");
  server.listen(Number(process.env.PORT ?? 8080), host, () => {
    const address = host.includes(":") ? `[${host}]` : host;
    console.log(`Twin Apex  http://${address}:${server.address().port}/`);
  });
}
