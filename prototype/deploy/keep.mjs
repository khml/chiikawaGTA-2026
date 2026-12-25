// 同じアドレスで版を差し替えても、遊んだ記録が残ることを確かめる。差し替えの前と後に、同じフォルダーを指定して流す。
//   node deploy/keep.mjs before <アドレス> <記録を置くフォルダー>
//   node deploy/keep.mjs after <アドレス> <同じフォルダー>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runSuite } from "../e2e/browser.mjs";
import { CREATURES } from "../src/creatures.ts";
import { ALL_SPOTS } from "../src/decor.ts";

const [when, page, folder] = process.argv.slice(2);
if (!["before", "after"].includes(when) || !page || !folder) throw new Error("使い方: node deploy/keep.mjs before|after <アドレス> <フォルダー>");
const work = resolve(folder);
const note = join(work, "before.json");
if (when === "before" && existsSync(note)) throw new Error(`${note} がすでにあります。別のフォルダーを指定してください`);
mkdirSync(work, { recursive: true });

const floor = ALL_SPOTS.find(({ fits }) => fits === "floor").id;
const PLAY = `(() => {
  const { shop, features } = game;
  shop.wallet.money = 4321;
  shop.receive('vase');
  shop.choose('ribbon', 0);
  shop.decorate('${floor}', 'vase');
  ${JSON.stringify(CREATURES.slice(0, 2).map(({ id }) => id))}.forEach((id) => features.get('field-guide').record(id));
  shop.save();
})()`;
const SEEN = `JSON.stringify({
  money: game.shop.wallet.money, owned: [...game.shop.owned].sort(), hats: game.shop.hats, room: game.shop.room,
  found: [...game.features.get('field-guide').guide.counts].sort() })`;
// 版ごとに名前の変わるプログラムで、どの版かを見分ける
const VERSION = "JSON.stringify([...document.scripts].map((s) => s.src.split('/').pop()).filter(Boolean))";

const { results } = await runSuite(async ({ check, ev, reload }) => {
  if (when === "before") {
    await ev(PLAY);
    await reload();
    const kept = { page, version: await ev(VERSION), seen: await ev(SEEN) };
    check("開き直すと、遊んだ記録がある", JSON.parse(kept.seen).found.length === 2, kept.seen);
    writeFileSync(note, JSON.stringify(kept, null, 1));
    return;
  }
  const kept = JSON.parse(readFileSync(note, "utf8"));
  const [version, seen] = [await ev(VERSION), await ev(SEEN)];
  check("差し替えの前と同じアドレスを開いている", page === kept.page, `${kept.page} → ${page}`);
  check("版が替わっている", version !== kept.version, `${kept.version} → ${version}`);
  check("お金、品、帽子、部屋、図鑑が、差し替えの前と同じ", seen === kept.seen, `${kept.seen}\n    ${seen}`);
}, { page, profile: join(work, "profile") });
for (const { name, passed, detail } of results) console.log(`${passed ? "✔" : "✖"} ${name}\n    ${detail}`);
process.exit(results.every(({ passed }) => passed) ? 0 : 1);
