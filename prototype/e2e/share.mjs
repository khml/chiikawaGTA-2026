// 共有用の1ファイルを、共有先と同じく、Blobから、WASMとlocalStorageなしで開いて確かめる。
import { readFileSync } from "node:fs";
import * as AREAS from "../src/areas/index.js";
import { SIDES } from "../src/layout.js";

const { PAGE = "index" } = process.env;
const LOAD_TRIES = 120;
const LIKE_SHARED_PLACE = `delete window.WebAssembly;
Object.defineProperty(window, "localStorage", { get() { throw new DOMException("使えません", "SecurityError"); } });`;

export default async function ({ adv, check, cmd, down, ev, ok, shot, up, wait }) {
  const html = readFileSync(new URL(`../dist/${PAGE}.packed.html`, import.meta.url), "utf8");
  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: LIKE_SHARED_PLACE });
  await ev(`location.href = URL.createObjectURL(new Blob([${JSON.stringify(html)}], { type: "text/html" }))`);
  let started = false;
  for (let i = 0; i < LOAD_TRIES && !started; i++) {
    await wait(250);
    started = await ev("location.protocol === 'blob:' && !!window.game").catch(() => false);
  }
  check("共有用のファイルが、Blobから始まる", started);
  if (!started) return;
  await ok("WASMとlocalStorageが使えない", "typeof WebAssembly === 'undefined' && (() => { try { localStorage; } catch { return true; } })()");
  await ev("window.__render = false; game.advance(0.1); game.views.forEach((view) => (view.traffic.cars.length = 0))");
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
