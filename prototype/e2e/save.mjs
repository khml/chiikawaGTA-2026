// セーブを書き出し、記録のない別のアドレスで読み込むと、続きから遊べる。
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CREATURES } from "../src/creatures.ts";
import { ALL_SPOTS } from "../src/decor.ts";
import { covered, spilled } from "./fits.mjs";

const LOAD_TRIES = 120;

/** アドレスが違うと記録が分かれるので、ポートの違うサーバーを2つ立てる。 */
async function serve() {
  const page = readFileSync(new URL("../dist/index.html", import.meta.url));
  const server = createServer((request, response) => {
    if (request.url === "/favicon.ico") return response.writeHead(204).end();
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => (server.closeAllConnections(), server.close()) };
}

export default async function ({ adv, brief, check, cmd, ev, middleOf, ok, phone, shot, wait }) {
  const work = mkdtempSync(join(tmpdir(), "chiikawa-save-"));
  const [first, second] = [await serve(), await serve()];

  async function until(expression) {
    for (let i = 0; i < LOAD_TRIES; i++) {
      if (await ev(expression).catch(() => false)) return true;
      await wait(250);
    }
    return false;
  }
  async function started(url) {
    if (!await until(`location.href === '${url}' && !window.__before && !!window.game`)) throw new Error("ゲームが起動しません");
    await ev("window.__render = false; game.advance(0.1)");
  }
  const visit = async (url) => {
    await ev("window.__before = true");
    await cmd("Page.navigate", { url });
    await started(url);
  };
  const press = async (selector) => {
    await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: "nearest" })`);
    const [x, y] = await middleOf(selector);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    // 「置き換える」はページを開き直すので、直後は game がないことがある
    await ev("window.game?.advance(0.2)");
  };
  /** スマートフォンは「☰」の項目、PCは右下のボタンから開く。 */
  async function openSheet() {
    if (!phone) return press("#save-open");
    await press("#menu-button");
    const index = await ev(`[...document.querySelectorAll('#menu button')].findIndex(b => b.textContent === 'セーブ')`);
    await ev(`document.querySelectorAll('#menu button')[${index}].id = 'save-item-${index}'`);
    await press(`#save-item-${index}`);
  }
  async function choose(path) {
    const { root } = await cmd("DOM.getDocument");
    const { nodeId } = await cmd("DOM.querySelector", { nodeId: root.nodeId, selector: "#save input[type=file]" });
    await cmd("DOM.setFileInputFiles", { nodeId, files: [path] });
  }
  const button = async (text) => {
    await ev(`[...document.querySelectorAll('#save button')].find(b => b.textContent.startsWith('${text}')).id = 'save-press'`);
    await press("#save-press");
    await ev("document.getElementById('save-press')?.removeAttribute('id')").catch(() => {});
  };
  const fits = async () => {
    const hidden = await ev(covered("#save button"));
    check("どのボタンも、送ると、ほかの部品に隠れずに押せる", !hidden, hidden);
    const wide = await ev(spilled("#save"));
    check("文字が枠からはみ出さない", !wide, wide);
    await ok("画面からはみ出さず、押す所は40px以上", `(() => {
    const panel = document.getElementById('save'), box = panel.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight + .5 && panel.scrollWidth <= panel.clientWidth
      && [...panel.querySelectorAll('button')].filter(b => b.getClientRects().length)
        .every(b => { const r = b.getBoundingClientRect(); return r.width >= 40 && r.height >= 39.5 }) })()`);
  };

  // キーの順番は読み込みで変わるので、並べ直して比べる
  const records = () => ev(`JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith('chiikawa-town')).sort()
    .map(k => [k, localStorage.getItem(k)]))`);
  const state = () => ev(`(() => { const { shop, album, features } = game, guide = features.get('field-guide').guide;
    return JSON.stringify({ money: shop.wallet.money, owned: [...shop.owned].sort(), hats: shop.hats, kits: shop.kits, room: shop.room,
      photos: album.list, walls: album.walls, found: [...guide.counts].sort() }) })()`);

  try {
    await cmd("Page.setDownloadBehavior", { behavior: "allow", downloadPath: work });
    await visit(first.url);
    const wall = ALL_SPOTS.find(({ fits: kind }) => kind === "wall").id;
    const floor = ALL_SPOTS.find(({ fits: kind }) => kind === "floor").id;
    await ev(`(() => {
      const { shop, album, features } = game;
      shop.wallet.money = 4321;
      ['vase', 'painting'].forEach(id => shop.receive(id));
      shop.choose('ribbon', 0);
      shop.decorate('${floor}', 'vase');
      const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
      canvas.getContext('2d').fillRect(5, 5, 20, 20);
      album.hang('${wall}', album.add(canvas.toDataURL('image/jpeg')).id);
      ${JSON.stringify(CREATURES.slice(0, 2).map(({ id }) => id))}.forEach(id => features.get('field-guide').record(id));
      localStorage.setItem('chiikawa-town:rooms', JSON.stringify({ cafe: { spots: {}, theme: null } }));
      localStorage.setItem('chiikawa-town:stories', JSON.stringify({ done: { cook: 1 }, open: {}, focus: null, writer: null, friendship: {} }));
      localStorage.setItem('chiikawa-town:garage', JSON.stringify({ owned: [], cars: [{}, {}, {}], gold: false }));
      localStorage.setItem('chiikawa-town:まだ知らない遊び', JSON.stringify({ level: 3 }));
      localStorage.setItem('chiikawa-town-sound', 'off');
      localStorage.setItem('よその記録', 'そのまま');
    })()`);
    await visit(first.url);
    const wanted = { records: await records(), state: await state() };

    await openSheet();
    await ok("書き出しの画面が開く", "!document.getElementById('save').hidden && document.getElementById('save').textContent.includes('ファイルに書き出す')");
    await fits();
    await shot("1export");
    await button("ファイルに書き出す");
    let name;
    for (let i = 0; i < LOAD_TRIES && !name; i++, await wait(250)) name = readdirSync(work).find((file) => file.endsWith(".json"));
    check("ファイルが保存される", /^chiikawa-town-\d{8}-\d{4}\.json$/.test(name ?? ""), name);
    const saved = join(work, name);
    check("ほかの鍵は入らない", !readFileSync(saved, "utf8").includes("よその記録"));

    await visit(second.url);
    await ok("別のアドレスには、記録がない", "!localStorage.getItem('chiikawa-town:field-guide') && game.shop.wallet.money !== 4321");
    await ev("game.shop.wallet.money = 7; game.shop.save()");
    await openSheet();
    await shot("2import");

    const before = await records();
    const bad = join(work, "bad.json");
    for (const [label, text] of brief ? [] : [["こわれたファイル", "{"], ["新しい版のファイル", JSON.stringify({ format: "chiikawa-town-save", version: 99 })]]) {
      writeFileSync(bad, text);
      await ev("document.querySelector('#save [role=status]').textContent = ''");
      await choose(bad);
      const said = await until("document.querySelector('#save [role=status]').textContent.includes('そのまま')");
      check(`${label}は断り、記録が変わらない`, said && await records() === before && await ev("document.getElementById('save-confirm').hidden"));
    }

    await choose(saved);
    await until("!document.getElementById('save-confirm').hidden");
    const asked = await ev("document.getElementById('save-confirm').textContent");
    check("置き換える前に、日時と、お金と図鑑の数を見せる",
      /\d{4}\/\d+\/\d+/.test(asked) && asked.includes("お金 4171円、図鑑 2種類") && asked.includes("お金 7円、図鑑 0種類"), asked);
    await ev("document.getElementById('save-confirm').scrollIntoView({ block: 'end' })");
    await fits();
    await shot("3confirm");
    check("確かめる前は、記録が変わらない", await records() === before);
    // 記録の中身は、画面の大きさを使わない
    if (brief) {
      await button("やめる");
      await ok("「やめる」を押すと、確かめる画面が閉じる", "document.getElementById('save-confirm').hidden && document.querySelector('#save [role=status]').textContent.includes('何も変えなかった')");
      return;
    }

    // 開き直す直前に古い状態を書き戻す遊びがあっても、読み込んだ記録が残ること
    await ev("addEventListener('pagehide', () => game.shop.save()); window.__before = true");
    await button("置き換える");
    await started(second.url);
    const got = { records: await records(), state: await state() };
    check("読み込むと、記録がすべて書き出したときと同じになる", got.records === wanted.records, `${got.records}\n${wanted.records}`);
    check("お金、品、図鑑、写真、部屋が同じになる", got.state === wanted.state, `${got.state}\n${wanted.state}`);
    await ok("ほかの鍵は書かない", "localStorage.getItem('よその記録') === null");
    await adv(1);
    await shot("4loaded");

    await cmd("Page.addScriptToEvaluateOnNewDocument", {
      source: "Object.defineProperty(window, 'localStorage', { get() { throw new Error('使えない') } })",
    });
    await visit(second.url);
    await openSheet();
    await ok("記録を残せない画面でも起動し、理由が分かる", `(() => { const panel = document.getElementById('save');
      return !panel.hidden && panel.textContent.includes('記録を残せない')
        && [...panel.querySelectorAll('button')].filter(b => b.getClientRects().length).length === 1 })()`);
    await shot("5unavailable");
  } finally {
    first.close();
    second.close();
    rmSync(work, { recursive: true, force: true });
  }
}
