// ビルド済みのゲームを、ブラウザで操作して確かめる。
//   npm run test:browser                          変えたファイルに関わるもの（関係分）
//   npm run test:browser -- --list                走らせずに、候補と時間の目安を見る
//   npm run test:browser -- --level さっと        段階で選ぶ（しない、計算だけ、さっと、関係分、全件）
//   npm run test:browser -- car                   名前に car を含むものだけ
//   npm run test:browser -- --kind night --screen 390x844   種類と画面で絞る
//   npm run test:browser -- car --shots           写真も撮る
//   PAGE=_template npm run test:browser -- world   npm run build -- _template で作った版で確かめる
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { stopIfMissing } from "../needs.mjs";
import { runSuite, SLOTS } from "./browser.mjs";
import { atLevel, choose, estimate, LEVELS, parse, recommend, tagsOf } from "./select.mjs";
import { SUITES } from "./catalog.mjs";

export { SUITES };
const { PAGE = "index" } = process.env;

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const TIMES = at("../test-results/times.json");
const RESULTS = at("../test-results/results.json");
const names = (suites) => suites.map(({ name }) => name).join(" ") || "なし";

/** 比べる相手から変わったファイル。まだコミットしていないものも含める。 */
function changedSince(base) {
  const git = (...args) => execFileSync("git", args, { cwd: at("../.."), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    .split("\0").filter(Boolean);
  try {
    return [...new Set([
      ...git("diff", "--name-only", "--no-renames", "-z", `${base}...HEAD`),
      ...git("diff", "--name-only", "--no-renames", "-z", "HEAD"),
      ...git("ls-files", "--others", "--exclude-standard", "-z"),
    ])];
  } catch (error) {
    throw new Error(`${base} と比べられません。--base で比べる相手を指定するか、--level で段階を選んでください\n${error.stderr}`);
  }
}

/** 結果がどの版のものかを示す。Gitのない写しでも流せるよう、分からないときは空にする。 */
function version() {
  try {
    return execFileSync("git", ["describe", "--always", "--dirty"], { cwd: at(".."), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

function readTimes() {
  try {
    return JSON.parse(readFileSync(TIMES, "utf8"));
  } catch {
    return {};
  }
}

function showChoices(changed, times) {
  const advice = recommend(changed);
  console.log(`変えたファイル: ${changed.length}件。段階の候補（＊がおすすめ）`);
  for (const { id, name, use } of LEVELS) {
    const { unit, suites } = atLevel(SUITES, id, changed);
    const parts = [unit && "計算のテスト", suites.length && `ブラウザ${suites.length}本（${estimate(suites, times, SLOTS)}）`];
    console.log(`${id === advice ? "＊" : "　"}${name}（${use}）: ${parts.filter(Boolean).join("と") || "なし"}`);
  }
  const { suites } = atLevel(SUITES, advice, changed);
  console.log(`おすすめで走るもの: ${names(suites)}`);
  console.log(`おすすめで確かめないもの: ${names(SUITES.filter((suite) => !suites.includes(suite)))}`);
}

async function main() {
  const options = parse(process.argv.slice(2));
  const needsChanges = options.list || !options.level || options.level === "related";
  const narrowedOnly = !options.level && !options.list && (options.words.length || options.kind || options.screen);
  const changed = needsChanges && !narrowedOnly ? changedSince(options.base) : [];
  const times = readTimes();
  const { unit, suites, skipped, unknown } = choose(SUITES, options, changed);
  if (options.list) showChoices(changed, times);
  console.log(`${options.list ? "この指定で走るもの" : "走らせる確認"}（${suites.length}本、${estimate(suites, times, SLOTS)}）: ${names(suites)}`);
  if (unknown.length) console.log(`⚠ どの確認にも結び付かないファイル: ${unknown.join(" ")}\n  e2e/select.mjs の RULES に足すか、走らせる確認を自分で選んでください`);
  if (options.list) {
    console.log("種類と画面:");
    suites.forEach((suite) => console.log(`  ${suite.name}　${Object.values(tagsOf(suite)).join("、")}`));
    return;
  }

  // three が無いと、このファイルは読み込めない。部品は npm run の前に package.json の pretest:browser で見る
  if (unit || suites.length) stopIfMissing({ browser: suites.length > 0 });
  let failed = 0;
  if (unit) {
    const { status } = spawnSync(process.execPath, ["--test", "--test-reporter=dot", ...(options.part ? [`--test-shard=${options.part.part}/${options.part.parts}`] : [])], { cwd: at(".."), stdio: "inherit" });
    console.log(status ? "✖ 計算のテスト" : "✔ 計算のテスト");
    if (status) failed++;
  }
  const game = new URL(`../dist/${PAGE}.html`, import.meta.url);
  if (suites.length && !existsSync(game)) throw new Error("先に npm run build を実行してください");

  let passed = 0;
  const started = new Date().toISOString();
  const done = {};
  const queue = [...suites];
  async function work() {
    for (let next; (next = queue.shift());) {
      const { name, file = name, phone, brief: short, hash = "" } = next;
      const { default: suite } = await import(`./${file}.mjs`);
      const shots = options.shots && at(`../test-results/${name}/`);
      const { results, seconds } = await runSuite(suite, { page: game.href + hash, shots, phone, brief: short });
      const bad = results.filter((result) => !result.passed);
      passed += results.length - bad.length;
      failed += bad.length;
      // 写真を撮ると遅くなるので、目安には撮らないときの時間だけを使う
      if (!shots) times[name] = seconds;
      done[name] = { seconds, items: results.map((result) => ({ name: result.name, passed: result.passed })) };
      console.log(`${bad.length ? "✖" : "✔"} ${name}（${results.length - bad.length}/${results.length}、${seconds}秒${short ? "、表示と操作だけ" : ""}）`);
    // 絞った画面に何が残っているかを、記録だけで確かめられるようにする
    if (short) console.log(`  見た項目: ${results.filter(({ passed }) => passed).map(({ name }) => name).join("／")}`);
      bad.forEach((result) => console.log(`  ✖ ${result.name}\n    ${result.detail}`));
    }
  }
  await Promise.all(Array.from({ length: SLOTS }, work));
  mkdirSync(at("../test-results/"), { recursive: true });
  writeFileSync(TIMES, JSON.stringify(times, null, 1));
  if (suites.length) writeFileSync(RESULTS, JSON.stringify({ commit: version(), started, ended: new Date().toISOString(), suites: done }, null, 1));
  console.log(`成功 ${passed} / 失敗 ${failed}　${options.shots ? "画面: prototype/test-results/" : "写真なし（撮るときは --shots）"}`);
  console.log(`走らせなかった確認（未確認、${skipped.length}本）: ${names(skipped)}`);
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
