// どの確認を走らせるかを決める。ブラウザもゲームも要らないので、計算のテストで確かめられる。

import { conditionsOf, SUITES } from "./catalog.mjs";
export { LISTED } from "./catalog.mjs";

export const LEVELS = [
  { id: "none", name: "しない", use: "文書だけの変更" },
  { id: "unit", name: "計算だけ", use: "計算や数値の変更" },
  { id: "quick", name: "さっと", use: "小さな変更、作業の途中" },
  { id: "related", name: "関係分", use: "ふだんのmainへの取り込み" },
  { id: "core", name: "毎回分", use: "広い範囲に効く変更" },
  { id: "all", name: "全件", use: "リリースの前" },
];

const WIDE = [
  /^prototype\/(package(-lock)?\.json|feature-files\.mjs|build\.mjs)$/,
  /^prototype\/e2e\/(actions|browser|run|screens|catalog|areas)\.mjs$/,
  /^prototype\/src\/(main|features|features\/index|area-view|world|movement|town\/(steps|windows))\.[jt]s$/,
];

// ブラウザで確かめる物がない変更。レースには別の確認がある。
const SKIP = [
  /^(?!prototype\/|assets\/)/,
  /\.(md|txt|d\.ts)$/,
  /^prototype\/test\/|\.test\.js$/,
  /^prototype\/(src\/race|e2e-race)\//,
  /^prototype\/(measure\/|needs\.mjs$)/,
  /^prototype\/e2e\/(record|select|paths|album)\.mjs$/,
  /^prototype\/src\/economy\.[jt]s$/,
];

const fileOf = ({ name, file = name }) => file;
const areaOf = ({ hash = "" }) => hash.match(/^#(?:to|area)=(.+)$/)?.[1];
function kindOf(suite) {
  const file = fileOf(suite);
  if (file.startsWith("../src/areas/")) return "area";
  return file.match(/^\.\.\/src\/features\/([^/]+)\/e2e$/)?.[1] ?? file;
}

export const tagsOf = (suite) => ({ kind: kindOf(suite), screen: suite.phone?.join("x") ?? "pc" });

const matches = (condition, suite) => typeof condition === "function" ? condition(suite) : condition;
const beforeRelease = (suite) => matches(conditionsOf(suite).releaseOnly, suite)
  || !["pc", "390x844"].includes(tagsOf(suite).screen);

// 同じパスを使う確認が多い。正規表現は変更ファイルごとに1度だけ調べる。
const byPath = new Map();
for (const suite of SUITES) {
  const { files = [], pcFiles = [] } = conditionsOf(suite);
  for (const pattern of suite.phone ? files : [...files, ...pcFiles]) {
    if (!(pattern instanceof RegExp) || pattern.global || pattern.sticky) throw new Error(`関係ファイルの指定が不正です: ${suite.name}`);
    if (!byPath.has(pattern)) byPath.set(pattern, new Set());
    byPath.get(pattern).add(suite.name);
  }
}

/** 変えたファイルに関わる確認と、どの確認にも結び付かなかったファイル。 */
export function related(suites, changed) {
  const picked = new Set();
  const unknown = [];
  for (const path of changed) {
    const wide = WIDE.some((pattern) => pattern.test(path));
    const area = path.match(/^prototype\/src\/areas\/([^/]+)\/(?!.*\.test\.js$)/)?.[1];
    const own = path.match(/^prototype\/e2e\/(.+)\.mjs$/)?.[1];
    const feature = path.match(/^prototype\/src\/features\/([^/]+)\/(?!.*\.(?:md|txt|test\.js|d\.ts)$)/)?.[1];
    const names = new Set();
    for (const [pattern, entries] of byPath) {
      if (pattern.test(path)) for (const name of entries) names.add(name);
    }
    const found = suites.filter((suite) =>
      names.has(suite.name) ||
      (wide && !conditionsOf(suite).long && !beforeRelease(suite)) ||
      (feature && kindOf(suite) === feature) ||
      (area && areaOf(suite) === area) ||
      (own && fileOf(suite) === own));
    found.forEach((suite) => picked.add(suite));
    if (!found.length && !SKIP.some((pattern) => pattern.test(path))) unknown.push(path);
  }
  return { suites: suites.filter((suite) => picked.has(suite)), unknown };
}

/** 段階ごとに走らせる物。unit は計算のテストを走らせるかどうか。 */
export function atLevel(suites, level, changed = []) {
  const quick = suites.filter((suite) => matches(conditionsOf(suite).quick, suite));
  if (level === "none") return { unit: false, suites: [], unknown: [] };
  if (level === "unit") return { unit: true, suites: [], unknown: [] };
  if (level === "quick") return { unit: true, suites: quick, unknown: [] };
  if (level === "core") return { unit: true, suites: suites.filter((suite) => !beforeRelease(suite)), unknown: [] };
  if (level === "all") return { unit: true, suites, unknown: [] };
  const { suites: near, unknown } = related(suites, changed);
  return { unit: true, suites: suites.filter((s) => quick.includes(s) || near.includes(s)), unknown };
}

/** 変えたファイルから、おすすめの段階を決める。 */
export function recommend(changed) {
  const code = changed.filter((path) => /^(prototype|assets)\//.test(path) && !/\.(md|txt)$/.test(path));
  if (!code.length) return "none";
  return code.every((path) => /^prototype\/test\/|\.test\.js$/.test(path)) ? "unit" : "related";
}

const VALUES = ["level", "kind", "screen", "base", "part"];
const FLAGS = ["list", "shots"];

/** 打たれた言葉を読む。知らない指定を黙って捨てると、確かめたつもりの漏れになるので、止める。 */
export function parse(args) {
  const options = { words: [], base: "main" };
  const rest = [...args];
  while (rest.length) {
    const arg = rest.shift();
    if (!arg.startsWith("--")) {
      options.words.push(arg);
      continue;
    }
    const [key, inline] = arg.slice(2).split(/=(.*)/s);
    if (FLAGS.includes(key)) options[key] = true;
    else if (VALUES.includes(key)) {
      const value = inline ?? rest.shift();
      if (!value || value.startsWith("--")) throw new Error(`--${key} の値がありません`);
      options[key] = value;
    } else throw new Error(`知らない指定です: ${arg}`);
  }
  if (options.level) {
    const level = LEVELS.find(({ id, name }) => [id, name].includes(options.level));
    if (!level) throw new Error(`知らない段階です: ${options.level}（${LEVELS.map(({ name }) => name).join("、")}）`);
    options.level = level.id;
  }
  if (options.part) {
    const [part, parts] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(options.part)?.slice(1).map(Number) ?? [];
    if (!(part <= parts)) throw new Error(`--part は 1/2 のように書きます: ${options.part}`);
    options.part = { part, parts };
  }
  return options;
}

/**
 * 走らせる物を決める。名前か札だけを指定したら、すべての確認から絞る。
 * 段階も指定したら、その段階の中で絞る。何も指定しなければ関係分。
 * part は、何台かに分けて流すときの受け持ち。前回の時間で釣り合わせると、機械ごとに分け方が変わり、どちらも流さない確認が出るので、並びの順だけで決める。
 */
export function choose(suites, { level, words, kind, screen, part }, changed) {
  const narrowed = words.length || kind || screen;
  const base = narrowed && !level ? { unit: false, suites, unknown: [] } : atLevel(suites, level ?? "related", changed);
  const picked = base.suites.filter((suite) => {
    const tags = tagsOf(suite);
    return (!words.length || words.some((word) => suite.name.includes(word)))
      && (!kind || kind.split(",").includes(tags.kind)) && (!screen || screen.split(",").includes(tags.screen));
  });
  if (narrowed && !picked.length) throw new Error("該当する確認がありません");
  const mine = part ? picked.filter((_, i) => i % part.parts === part.part - 1) : picked;
  return { ...base, suites: mine, skipped: suites.filter((suite) => !mine.includes(suite)) };
}

/** 前回の時間から出す目安。同時に走らせる数で割る。1本でも記録がなければ、その本数も添える。 */
export function estimate(suites, times, slots) {
  if (!suites.length) return "0分";
  const known = suites.filter(({ name }) => name in times);
  if (!known.length) return "不明";
  const minutes = known.reduce((sum, { name }) => sum + times[name], 0) / slots / 60;
  const left = suites.length - known.length;
  return `約${minutes < 1 ? "1分以内" : `${Math.round(minutes)}分`}${left ? `と、不明${left}本` : ""}`.replace("約1分以内", "1分以内");
}
