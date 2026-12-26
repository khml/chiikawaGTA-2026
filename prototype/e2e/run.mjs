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
import * as AREAS from "../src/areas/index.js";
import { stopIfMissing } from "../needs.mjs";
import { runSuite, SLOTS } from "./browser.mjs";
import { atLevel, choose, estimate, LEVELS, parse, recommend, tagsOf } from "./select.mjs";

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
// 遊びの流れの全部は、パソコンと縦のスマートフォンで確かめる。同じ流れをほかの画面で繰り返すと、全件の時間の多くを占める。
// 印の付いた確認は、その画面でしか起きない不具合（はみ出し、重なり、指の操作）までを見て終える。画面ごとの差は、各ファイルの brief の所にある
const brief = (phone) => Boolean(phone) && ![PHONES[0], SCREENS[0]].includes(phone);
const extra = PAGE === "index" ? [] : Object.values(await import(`../src/areas/${PAGE}/index.js`));

export const SUITES = [
  { name: "car" },
  { name: "mission" },
  { name: "traffic" },
  { name: "shop" },
  { name: "villagers" },
  { name: "residents" },
  ...[undefined, ...PHONES].map((phone) => ({ name: ["quests", phone?.join("x")].filter(Boolean).join("-"), file: "quests", phone, brief: brief(phone) })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["room", phone?.join("x")].filter(Boolean).join("-"), file: "room", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["rooms", phone?.join("x")].filter(Boolean).join("-"), file: "rooms", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["works", phone?.join("x")].filter(Boolean).join("-"), file: "works", phone, brief: brief(phone) })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["nooks", phone?.join("x")].filter(Boolean).join("-"), file: "nooks", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["decor", phone?.join("x")].filter(Boolean).join("-"), file: "decor", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["hunt", phone?.join("x")].filter(Boolean).join("-"), file: "hunt", phone, hash: "#area=field" })),
  ...[undefined, ...PHONES.slice(0, 1)].map((phone) => ({ name: ["boss", phone?.join("x")].filter(Boolean).join("-"), file: "boss", phone, hash: "#area=field" })),
  { name: "boss-again", hash: "#area=field" },
  ...[undefined, PHONES[0], PHONES[2]].map((phone) => ({ name: ["scare", phone?.join("x")].filter(Boolean).join("-"), file: "scare", phone, hash: "#area=forest" })),
  ...[undefined, PHONES[0], PHONES[2]].map((phone) => ({ name: ["concert", phone?.join("x")].filter(Boolean).join("-"), file: "concert", phone, hash: "#area=festival" })),
  { name: "party" },
  ...[undefined, ...SCREENS, [320, 568], [568, 320]].map((phone) => ({ name: ["ramen", phone?.join("x")].filter(Boolean).join("-"), file: "ramen", phone, hash: "#area=forest" })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["meal", phone?.join("x")].filter(Boolean).join("-"), file: "meal", phone })),
  // 1本が長くならないよう、買って飛んで下りるまでと、使えない場面に分ける
  ...["", "#limits"].flatMap((hash) => [undefined, PHONES[0], PHONES[2]].map((phone) => ({
    name: ["fly", hash.slice(1), phone?.join("x")].filter(Boolean).join("-"), file: "fly", phone, hash,
  }))),
  // 高い所から見下ろすと地上より遠くまで映るので、描く量はエリアごとに測り直す
  ...Object.values(AREAS).flatMap(({ id }) => [undefined, ...SCREENS].map((phone) => ({
    name: ["fly-sky", id, phone?.join("x")].filter(Boolean).join("-"), file: "fly", phone, hash: `#to=${id}`,
  }))),
  // 先につないだエリアは、草原からまっすぐは行けないので、エリアの確認（area-）で行き来を見る
  ...[...Object.values(AREAS), ...extra].filter(({ side, beyond }) => side && !beyond)
    .map(({ id }) => ({ name: `world-${id}`, file: "world", hash: `#to=${id}` })),
  // 縦持ち、小さい縦持ち、いちばん小さい横持ち。部品の重なりは小さい画面で起きやすい
  ...[...PHONES, ...SCREENS].map((phone) => ({ name: `touch-${phone.join("x")}`, file: "touch", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["boat", phone?.join("x")].filter(Boolean).join("-"), file: "boat", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["ferry", phone?.join("x")].filter(Boolean).join("-"), file: "ferry", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["river-play", phone?.join("x")].filter(Boolean).join("-"), file: "river-play", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["river", phone?.join("x")].filter(Boolean).join("-"), file: "river", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["river-season", phone?.join("x")].filter(Boolean).join("-"), file: "river-season", phone })),
  { name: "wreck", hash: "#area=festival" },
  { name: "shake" },
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["mountain-life", phone?.join("x")].filter(Boolean).join("-"), file: "mountain-life", phone, hash: "#area=mountain" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["village-life", phone?.join("x")].filter(Boolean).join("-"), file: "village-life", phone, hash: "#area=village" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["slope", phone?.join("x")].filter(Boolean).join("-"), file: "slope", phone, hash: "#slope" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["wide", phone?.join("x")].filter(Boolean).join("-"), file: "wide", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["wide-river", phone?.join("x")].filter(Boolean).join("-"), file: "wide-river", phone })),
  { name: "shake-390x844", file: "shake", phone: PHONES[0] },
  { name: "menu-pc", file: "menu" },
  ...[...SCREENS, [320, 568], [568, 320]].map((phone) => ({ name: `menu-${phone.join("x")}`, file: "menu", phone })),
  { name: "damage" },
  ...PHONES.map((phone) => ({ name: `damage-${phone.join("x")}`, file: "damage", phone })),
  { name: "sound" },
  { name: "impact-sound" },
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["bgm", phone?.join("x")].filter(Boolean).join("-"), file: "bgm", phone })),
  ...PHONES.slice(0, 1).map((phone) => ({ name: `sound-${phone.join("x")}`, file: "sound", phone })),
  ...[...SCREENS, [320, 568], [568, 320]].map((phone) => ({ name: `compact-${phone.join("x")}`, file: "compact", phone })),
  ...[...SCREENS, [320, 568], [568, 320]].map((phone) => ({ name: `guide-${phone.join("x")}`, file: "guide", phone })),
  { name: "compact-pc", file: "compact" },
  ...[undefined, ...PHONES, ...SCREENS].map((phone) => ({ name: `repair-${phone?.join("x") ?? "pc"}`, file: "repair", phone })),
  { name: "onstage", phone: [402, 690] },
  { name: "ahead", phone: [402, 690] },
  { name: "camera" },
  ...[PHONES[0], PHONES[2]].map((phone) => ({ name: `one-hand-${phone.join("x")}`, file: "one-hand", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["sled", phone?.join("x")].filter(Boolean).join("-"), file: "sled", phone, hash: "#area=mountain" })),
  ...[undefined, PHONES[0], PHONES[2]].map((phone) => ({ name: ["cape-beach", phone?.join("x")].filter(Boolean).join("-"), file: "cape", phone, hash: "#area=beach" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["tower", phone?.join("x")].filter(Boolean).join("-"), file: "tower", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["field-play", phone?.join("x")].filter(Boolean).join("-"), file: "field-play", phone, hash: "#area=field" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["bakery", phone?.join("x")].filter(Boolean).join("-"), file: "bakery", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["treehouse", phone?.join("x")].filter(Boolean).join("-"), file: "treehouse", phone })),
  // カメラの距離と描く量は、チケットで基準にする縦横の画面で確かめる
  ...SCREENS.map((phone) => ({ name: `camera-${phone.join("x")}`, file: "camera", phone })),
  { name: "borrow" },
  ...PHONES.map((phone) => ({ name: `borrow-${phone.join("x")}`, file: "borrow-phone", phone })),
  { name: "borrow-mission-meadow", file: "borrow-mission", hash: "#area=meadow" },
  { name: "borrow-errand-forest", file: "borrow-mission", hash: "#area=forest&do=errand" },
  { name: "night" },
  ...PHONES.map((phone) => ({ name: `night-${phone.join("x")}`, file: "night", phone, brief: brief(phone) })),
  ...[...Object.values(AREAS), ...extra].flatMap(({ id }) => [undefined, ...SCREENS].map((phone) => ({
    name: ["budget", id, phone?.join("x")].filter(Boolean).join("-"), file: "budget", phone, hash: `#to=${id}`,
  }))),
  ...Object.values(AREAS).map(({ id }) => ({ name: `break-${id}`, file: "break", hash: `#to=${id}` })),
  ...["meadow", "beach", "festival", "field"].map((id) => ({ name: `props-${id}`, file: "props", hash: `#to=${id}` })),
  ...["meadow", "beach", "festival", "forest", "field"].map((id) => ({ name: `broken-play-${id}`, file: "broken-play", hash: `#area=${id}` })),
  // 草原へ届ける配達
  { name: "broken-errand-forest", file: "broken-errand", hash: "#area=forest" },
  ...Object.values(AREAS).filter(({ errand }) => errand)
    .flatMap(({ id }) => [undefined, PHONES[0], PHONES[2]].map((phone) => ({
      name: ["errand", id, phone?.join("x")].filter(Boolean).join("-"), file: "errand", phone, hash: `#area=${id}`,
    }))),
  ...["meadow", "beach", "festival", "forest", "field"].flatMap((id) => [undefined, ...PHONES].map((phone) => ({
    name: ["play", id, phone?.join("x")].filter(Boolean).join("-"), file: "play", phone, hash: `#area=${id}`,
  }))),
  ...["meadow", "beach", "field", "mountain", "village"].flatMap((id) => [undefined, PHONES[0]].map((phone) => ({
    name: ["deliver", id, phone?.join("x")].filter(Boolean).join("-"), file: "deliver", phone, hash: `#area=${id}`,
  }))),
  // エリア固有の遊びの確認は、そのエリアのフォルダーにある
  ...[...Object.values(AREAS), ...extra]
    .map(({ id }) => ({ id, file: `../src/areas/${id}/e2e` }))
    .filter(({ file }) => existsSync(new URL(`${file}.mjs`, import.meta.url)))
    .flatMap(({ id, file }) => [undefined, ...PHONES].map((phone) => ({
      name: ["area", id, phone?.join("x")].filter(Boolean).join("-"), file, phone, hash: `#area=${id}`,
    }))),
  ...[undefined, PHONES[0], PHONES[2]].map((phone) => ({
    name: ["swim-beach", phone?.join("x")].filter(Boolean).join("-"), file: "swim", phone, hash: "#area=beach",
  })),
  ...[undefined, PHONES[0], PHONES[2]].map((phone) => ({
    name: ["sea-play-beach", phone?.join("x")].filter(Boolean).join("-"), file: "sea-play", phone, hash: "#area=beach",
  })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["clothes", phone?.join("x")].filter(Boolean).join("-"), file: "clothes", phone })),
  ...[undefined, ...SCREENS, PHONES[1], PHONES[2]].map((phone) => ({ name: ["photo", phone?.join("x")].filter(Boolean).join("-"), file: "photo", phone, brief: brief(phone) })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["notice", phone?.join("x")].filter(Boolean).join("-"), file: "notice", phone, brief: brief(phone) })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["field-guide", phone?.join("x")].filter(Boolean).join("-"), file: "field-guide", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["friends", phone?.join("x")].filter(Boolean).join("-"), file: "friends", phone })),
  // 1本が長くならないよう、話す相手ごとに分ける。小さい画面は収まりだけを見る
  ...["cook", "gourmet", "bookseller", "explorer", "picnic", "cook2", "gourmet2", "bookseller2", "explorer2", "maruta"].flatMap((story) => [undefined, PHONES[0]].map((phone) => ({
    name: ["stories", story, phone?.join("x")].filter(Boolean).join("-"), file: "stories", phone, hash: `#story=${story}`,
  }))),
  ...PHONES.slice(1).map((phone) => ({ name: `stories-screens-${phone.join("x")}`, file: "stories", phone, hash: "#story=screens" })),
  { name: "bench-390x844", file: "bench", phone: PHONES[0] },
  { name: "site" },
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["loading", phone?.join("x")].filter(Boolean).join("-"), file: "loading", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["daily", phone?.join("x")].filter(Boolean).join("-"), file: "daily", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["welcome", phone?.join("x")].filter(Boolean).join("-"), file: "welcome", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["resume", phone?.join("x")].filter(Boolean).join("-"), file: "resume", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["route", phone?.join("x")].filter(Boolean).join("-"), file: "route", phone, brief: brief(phone) })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["routine", phone?.join("x")].filter(Boolean).join("-"), file: "routine", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["save", phone?.join("x")].filter(Boolean).join("-"), file: "save", phone, brief: brief(phone) })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["loose", phone?.join("x")].filter(Boolean).join("-"), file: "loose", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["tumble", phone?.join("x")].filter(Boolean).join("-"), file: "tumble", phone, hash: "#area=field" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["weather", phone?.join("x")].filter(Boolean).join("-"), file: "weather", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["talents", phone?.join("x")].filter(Boolean).join("-"), file: "talents", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["storefronts", phone?.join("x")].filter(Boolean).join("-"), file: "storefronts", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["tour-bus", phone?.join("x")].filter(Boolean).join("-"), file: "tour-bus", phone })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["bus", phone?.join("x")].filter(Boolean).join("-"), file: "bus", phone })),
  ...[undefined, PHONES[0], PHONES[2]].map((phone) => ({ name: ["park", phone?.join("x")].filter(Boolean).join("-"), file: "park", phone, hash: "#area=festival" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["season-festival", phone?.join("x")].filter(Boolean).join("-"), file: "season-festival", phone, hash: "#area=festival" })),
  ...[undefined, PHONES[0]].map((phone) => ({ name: ["boulevard", phone?.join("x")].filter(Boolean).join("-"), file: "boulevard", phone })),
  ...[undefined, ...PHONES].map((phone) => ({ name: ["garage", phone?.join("x")].filter(Boolean).join("-"), file: "garage", phone })),
];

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
