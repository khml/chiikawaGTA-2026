// ビルド済みのゲームを、ブラウザで操作して確かめる。
//   npm run test:browser            すべて
//   npm run test:browser -- car     名前に car を含むものだけ
//   PAGE=_template npm run test:browser -- world   npm run build -- _template で作った版で確かめる
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as AREAS from "../src/areas/index.js";
import { runSuite, SLOTS } from "./browser.mjs";

const { PAGE = "index" } = process.env;
const PHONES = [
  [390, 844],
  [320, 568],
  [568, 320],
];
// ブラウザの帯を除いた基準の画面。遊び切る確認まで増やすと長くなるので、部品の位置、カメラの距離、描く量を見る確認だけに使う
const SCREENS = [
  [390, 664],
  [750, 330],
];
const extra = PAGE === "index" ? [] : Object.values(await import(`../src/areas/${PAGE}/index.js`));

const SUITES = [
  { name: "car" },
  { name: "mission" },
  { name: "traffic" },
  { name: "shop" },
  { name: "villagers" },
  { name: "residents" },
  ...[undefined, ...PHONES].map((phone) => ({ name: ["quests", phone?.join("x")].filter(Boolean).join("-"), file: "quests", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["room", phone?.join("x")].filter(Boolean).join("-"), file: "room", phone })),
  { name: "party" },
  ...[...Object.values(AREAS), ...extra].filter(({ side }) => side)
    .map(({ id }) => ({ name: `world-${id}`, file: "world", hash: `#to=${id}` })),
  // 縦持ち、小さい縦持ち、いちばん小さい横持ち。部品の重なりは小さい画面で起きやすい
  ...[...PHONES, ...SCREENS].map((phone) => ({ name: `touch-${phone.join("x")}`, file: "touch", phone })),
  { name: "menu-pc", file: "menu" },
  ...[...SCREENS, [320, 568], [568, 320]].map((phone) => ({ name: `menu-${phone.join("x")}`, file: "menu", phone })),
  { name: "damage" },
  ...PHONES.map((phone) => ({ name: `damage-${phone.join("x")}`, file: "damage", phone })),
  { name: "sound" },
  { name: "impact-sound" },
  ...PHONES.slice(0, 1).map((phone) => ({ name: `sound-${phone.join("x")}`, file: "sound", phone })),
  ...[...SCREENS, [320, 568], [568, 320]].map((phone) => ({ name: `compact-${phone.join("x")}`, file: "compact", phone })),
  ...[...SCREENS, [320, 568], [568, 320]].map((phone) => ({ name: `guide-${phone.join("x")}`, file: "guide", phone })),
  { name: "compact-pc", file: "compact" },
  { name: "camera" },
  // カメラの距離と描く量は、チケットで基準にする縦横の画面で確かめる
  ...SCREENS.map((phone) => ({ name: `camera-${phone.join("x")}`, file: "camera", phone })),
  { name: "night" },
  ...PHONES.map((phone) => ({ name: `night-${phone.join("x")}`, file: "night", phone })),
  ...[...Object.values(AREAS), ...extra].flatMap(({ id }) => [undefined, ...SCREENS].map((phone) => ({
    name: ["budget", id, phone?.join("x")].filter(Boolean).join("-"), file: "budget", phone, hash: `#to=${id}`,
  }))),
  ...Object.values(AREAS).map(({ id }) => ({ name: `break-${id}`, file: "break", hash: `#to=${id}` })),
  ...["meadow", "beach", "festival", "field"].map((id) => ({ name: `props-${id}`, file: "props", hash: `#to=${id}` })),
  ...["meadow", "beach", "festival", "forest", "field"].map((id) => ({ name: `broken-play-${id}`, file: "broken-play", hash: `#area=${id}` })),
  // 草原へ届ける配達
  { name: "broken-errand-forest", file: "broken-errand", hash: "#area=forest" },
  ...Object.values(AREAS).filter(({ errand }) => errand)
    .map(({ id }) => ({ name: `errand-${id}`, file: "errand", hash: `#area=${id}` })),
  ...["meadow", "beach", "festival", "forest", "field"].flatMap((id) => [undefined, ...PHONES].map((phone) => ({
    name: ["play", id, phone?.join("x")].filter(Boolean).join("-"), file: "play", phone, hash: `#area=${id}`,
  }))),
  // エリア固有の遊びの確認は、そのエリアのフォルダーにある
  ...[...Object.values(AREAS), ...extra]
    .map(({ id }) => ({ id, file: `../src/areas/${id}/e2e` }))
    .filter(({ file }) => existsSync(new URL(`${file}.mjs`, import.meta.url)))
    .flatMap(({ id, file }) => [undefined, ...PHONES].map((phone) => ({
      name: ["area", id, phone?.join("x")].filter(Boolean).join("-"), file, phone, hash: `#area=${id}`,
    }))),
  { name: "share" },
];

const game = new URL(`../dist/${PAGE}.html`, import.meta.url);
if (!existsSync(game)) throw new Error("先に npm run build を実行してください");

const wanted = process.argv.slice(2);
const queue = SUITES.filter(({ name }) => !wanted.length || wanted.some((word) => name.includes(word)));
if (!queue.length) throw new Error(`該当する確認がありません: ${wanted.join(" ")}`);

let passed = 0;
let failed = 0;
async function work() {
  for (let next; (next = queue.shift());) {
    const { name, file = name, phone, hash = "" } = next;
    const { default: suite } = await import(`./${file}.mjs`);
    const shots = fileURLToPath(new URL(`../test-results/${name}/`, import.meta.url));
    const results = await runSuite(suite, { page: game.href + hash, shots, phone });
    const bad = results.filter((result) => !result.passed);
    passed += results.length - bad.length;
    failed += bad.length;
    console.log(`${bad.length ? "✖" : "✔"} ${name}（${results.length - bad.length}/${results.length}）`);
    bad.forEach((result) => console.log(`  ✖ ${result.name}\n    ${result.detail}`));
  }
}
await Promise.all(Array.from({ length: SLOTS }, work));
console.log(`成功 ${passed} / 失敗 ${failed}　画面: prototype/test-results/`);
process.exitCode = failed ? 1 : 0;
