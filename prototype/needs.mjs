// 試験に要る物の一覧（package.json）と、いまの機械を比べる。足りないまま始めると、版のせいの不合格と見分けられない。
//   node needs.mjs [--browser] [フォルダー]   足りない物の名前を出し、あれば1で終わる。--browser は Chrome も見る
//   node needs.mjs --machine                 仮想マシンの準備（measure/prepare.sh）に渡す、Node.js と Chrome の版と、OSの部品の名前
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const read = (file) => JSON.parse(readFileSync(file, "utf8"));

/** 確認に使う Chrome。環境変数 CHROME があれば、それを使う。見つからなければ undefined。 */
export function findChrome({ folder = HERE, home = homedir() } = {}) {
  if (process.env.CHROME) return process.env.CHROME;
  // 版が違うと、字の幅と描く速さが変わる
  const { machine } = read(join(folder, "package.json"));
  return globSync(join(home, `.cache/ms-playwright/*-${machine?.chrome ?? "*"}/*/{chrome-,}headless{-,_}shell`))[0];
}

/** package-lock.json と、入っている部品の違い。別のOS用の部品は、入っていなくてよい。 */
function missingPackages(folder) {
  const { packages } = read(join(folder, "package-lock.json"));
  return Object.entries(packages).flatMap(([path, { version, optional }]) => {
    if (!path) return [];
    const file = join(folder, path, "package.json");
    const name = path.replace(/^.*node_modules\//, "");
    if (!existsSync(file)) return optional ? [] : [`${name} ${version}（入っていない）`];
    const own = read(file).version;
    return own === version ? [] : [`${name} ${version}（入っているのは ${own}）`];
  });
}

function missingChrome(options) {
  const found = findChrome(options);
  if (!found) return [`Chrome ${read(join(options.folder, "package.json")).machine?.chrome ?? ""}（見つからない。環境変数 CHROME でも指定できる）`];
  // 実行ファイルがあっても、OSの部品が無いと起動しない
  const { status, stderr, error } = spawnSync(found, ["--version"], { encoding: "utf8" });
  return status === 0 ? [] : [`Chrome（${found} が動かない: ${(stderr || error?.message || "").trim().split("\n")[0]}）`];
}

/** 足りない物の名前。 */
export function missing({ folder = HERE, browser = false, home = homedir() } = {}) {
  const node = process.features.typescript ? [] : [`Node.js ${read(join(folder, "package.json")).engines.node}（いまは ${process.version}）`];
  return [...node, ...missingPackages(folder), ...(browser ? missingChrome({ folder, home }) : [])];
}

/** 足りない物があれば、名前を出して、試験を始めずに終わる。 */
export function stopIfMissing(options) {
  const names = missing(options);
  if (!names.length) return;
  console.error(`足りない物があるので、始めません。\n${names.map((name) => `- ${name}`).join("\n")}\n部品は npm ci で、仮想マシンは measure/prepare.sh でそろう`);
  process.exit(2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [flags, folders] = [true, false].map((flag) => process.argv.slice(2).filter((word) => word.startsWith("--") === flag));
  const folder = resolve(folders[0] ?? HERE);
  if (flags.includes("--machine")) {
    const { node, chrome, apt } = read(join(folder, "package.json")).machine;
    console.log([node, chrome, ...apt].join(" "));
  } else stopIfMissing({ folder, browser: flags.includes("--browser") });
}
