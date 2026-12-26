import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { featureFolders, source } from "../feature-files.mjs";
import { allAreas } from "./areas.mjs";

// 分担は順番で決まる。以前からある確認は、同じファイルの後半（.more）も元の位置に残す。
// 新しい遊びはこの列に足さず、遊びのフォルダーから末尾に集める。
const order = `
  car mission traffic shop villagers residents quests room rooms works nooks decor hunt boss boss-again scare concert
  party ramen meal fly world touch boat ferry river-play river river-season wreck shake mountain-life village-life slope
  wide wide-river shake.more menu damage sound impact-sound bgm sound.more compact guide compact.more repair onstage
  ahead camera one-hand sled cape tower field-play bakery treehouse camera.more borrow borrow-phone borrow-mission
  night budget break props broken-play broken-errand errand play deliver area swim sea-play clothes photo notice
  field-guide friends stories bench site loading daily welcome resume route routine save loose tumble weather talents
  storefronts tour-bus bus park season-festival boulevard garage
`.trim().split(/\s+/);

export async function featureChecks(root = source) {
  const result = [];
  for (const id of featureFolders(root)) {
    const path = join(root, "features", id, "e2e.mjs");
    if (!existsSync(path)) continue;
    const { checks, default: run } = await import(pathToFileURL(path));
    if (typeof run !== "function" || !checks?.suites?.length) throw new Error(`${path} に確認と実行条件が必要です`);
    const file = `../src/features/${id}/e2e`;
    result.push({ ...checks, suites: checks.suites.map((suite) => ({ ...suite, file })) });
  }
  return result;
}

export const LISTED = [...new Set(order.map((entry) => entry.split(".")[0]))];
const groups = [];
for (const entry of order) {
  if (entry === "area") {
    for (const { id } of allAreas) {
      const url = new URL(`../src/areas/${id}/e2e.mjs`, import.meta.url);
      if (existsSync(url)) groups.push((await import(url)).checks);
    }
  } else {
    const [file, part = "suites"] = entry.split(".");
    const { checks } = await import(`./${file}.mjs`);
    if (!checks?.[part]?.length) throw new Error(`確認の実行条件がありません: ${entry}`);
    groups.push({ ...checks, suites: checks[part] });
  }
}
groups.push(...await featureChecks());

export const SUITES = [];
const conditions = new Map();
for (const group of groups) {
  for (const suite of group.suites) {
    if (!suite.name || conditions.has(suite.name)) throw new Error(`確認の名前が空か重複しています: ${suite.name}`);
    conditions.set(suite.name, group);
    SUITES.push(suite);
  }
}

// 時間の記録と分担に使う一覧は、選択条件を分けて従来の形式で渡す。
export const conditionsOf = (suite) => conditions.get(suite.name) ?? {};
