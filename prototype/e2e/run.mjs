// ビルド済みのゲームを、ブラウザで操作して確かめる。
//   npm run test:browser            すべて
//   npm run test:browser -- car     名前に car を含むものだけ
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runSuite } from "./browser.mjs";

const SUITES = [
  { name: "car" },
  { name: "mission" },
  { name: "traffic" },
  { name: "shop" },
  { name: "villagers" },
  { name: "party" },
  // 縦持ち、小さい縦持ち、いちばん小さい横持ち。部品の重なりは小さい画面で起きやすい
  ...[
    [390, 844],
    [320, 568],
    [568, 320],
  ].map((phone) => ({ name: `touch-${phone.join("x")}`, file: "touch", phone })),
];
// 描画をCPUで行うので、増やすと互いに遅くなり時間切れになる
const PARALLEL = 2;

const game = new URL("../dist/index.html", import.meta.url);
if (!existsSync(game)) throw new Error("先に npm run build を実行してください");

const wanted = process.argv.slice(2);
const queue = SUITES.filter(({ name }) => !wanted.length || wanted.some((word) => name.includes(word)));
if (!queue.length) throw new Error(`該当する確認がありません: ${wanted.join(" ")}`);

let passed = 0;
let failed = 0;
async function work() {
  for (let next; (next = queue.shift());) {
    const { name, file = name, phone } = next;
    const { default: suite } = await import(`./${file}.mjs`);
    const shots = fileURLToPath(new URL(`../test-results/${name}/`, import.meta.url));
    const results = await runSuite(suite, { page: game.href, shots, phone });
    const bad = results.filter((result) => !result.passed);
    passed += results.length - bad.length;
    failed += bad.length;
    console.log(`${bad.length ? "✖" : "✔"} ${name}（${results.length - bad.length}/${results.length}）`);
    bad.forEach((result) => console.log(`  ✖ ${result.name}\n    ${result.detail}`));
  }
}
await Promise.all(Array.from({ length: PARALLEL }, work));
console.log(`成功 ${passed} / 失敗 ${failed}　画面: prototype/test-results/`);
process.exitCode = failed ? 1 : 0;
