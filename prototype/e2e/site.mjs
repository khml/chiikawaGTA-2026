// 配る版（dist/site/）を、デプロイ先と同じ約束で配り、分けたファイルから始まるかを確かめる。
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import * as AREAS from "../src/areas/index.js";
import { SIDES } from "../src/layout.js";

const SITE = new URL("../dist/site/", import.meta.url);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
const LOAD_TRIES = 120;

export default async function ({ adv, check, cmd, down, ev, ok, shot, up, wait }) {
  let asked = [];
  const server = createServer(async (request, response) => {
    const path = request.url.split("?")[0].slice(1) || "index.html";
    if (path === "favicon.ico") return response.writeHead(204).end();
    asked.push(path);
    const data = await readFile(new URL(path, SITE)).catch(() => null);
    if (!data) return response.writeHead(404).end();
    response.writeHead(200, {
      "Content-Type": TYPES[extname(path)],
      "Cache-Control": path.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache",
    }).end(data);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  async function open() {
    asked = [];
    await cmd("Page.navigate", { url });
    let started = false;
    for (let i = 0; i < LOAD_TRIES && !started; i++) {
      await wait(250);
      started = await ev(`location.href === '${url}' && !!window.game`).catch(() => false);
    }
    return started;
  }
  try {
    check("分けたファイルから、遊び始められる", await open());
    check("プログラムとモデルを、別々に読み込む", asked.some((path) => path.endsWith(".js")) && asked.some((path) => path.endsWith(".glb")));
    await cmd("Page.navigate", { url: "about:blank" });
    const again = await open();
    check(`2回目は、変わっていないファイルを読み込み直さない（${asked.join("、")}）`, again && asked.every((path) => path === "index.html"));
    if (again) await tour({ adv, check, down, ev, ok, shot, up });
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

async function tour({ adv, check, down, ev, ok, shot, up }) {
  await ev("window.__render = false; game.prepareAll(); game.advance(0.1); game.views.forEach((view) => (view.traffic.cars.length = 0))");
  await ok("4体と住人が、草原にいる", "game.characters.length === 4 && game.area.id === 'meadow' && game.villagers.circles.length > 0");
  await shot("start");

  /** エリアの間の道を、もう一方のエリアに入るまで走る。sign は行きが 1、帰りが -1。 */
  async function run({ x, z }, sign, goal) {
    await ev(`game.board.wait(); game.view.yaw = ${Math.atan2(-x * sign, -z * sign)}`);
    await down("ShiftLeft", "Shift");
    await down("KeyW", "w");
    let arrived = false;
    for (let i = 0; i < 60 && !arrived; i++) {
      await adv(0.5);
      arrived = await ev(`game.area.id === '${goal}'`);
    }
    await up("KeyW", "w");
    await up("ShiftLeft", "Shift");
    return arrived;
  }

  for (const { id, name, side } of Object.values(AREAS).filter((area) => area.side)) {
    const { x, z, at } = SIDES[side];
    await ev(`game.characters[game.active].position.set(${x * 23 + Math.abs(z) * at}, 0, ${z * 23 + Math.abs(x) * at}); game.view.target = null`);
    check(`${name}へ行ける`, await run(SIDES[side], 1, id));
    await shot(id);
    check(`${name}から草原へ戻れる`, await run(SIDES[side], -1, "meadow"));
  }
}
