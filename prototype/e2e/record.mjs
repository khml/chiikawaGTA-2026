// 確認の結果を項目ごとに残し、直す前と後を比べる。
// 使い方: node e2e/record.mjs 前.json[,前2.json] 後.json[,後2.json]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// 倍率や回数を名前に含む項目がある。測るたびに変わるので、値が違うだけなら同じ項目とみなす
const plain = (name) => name.replace(/-?\d+(\.\d+)?/g, "0");

/** 2台で分けて流した結果を1つにする。同じ確認が両方にあれば、数えまちがいになるので止める。 */
export function join(records) {
  const suites = {};
  for (const record of records) {
    for (const [name, entry] of Object.entries(record.suites)) {
      if (suites[name]) throw new Error(`${name} が2つの結果にあります`);
      suites[name] = entry;
    }
  }
  return suites;
}

/** 確認ごとに、減った項目、増えた項目、合格から不合格に変わった項目を返す。 */
export function compare(before, after) {
  const found = [];
  for (const suite of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const left = (before[suite]?.items ?? []).map((item) => ({ ...item, key: plain(item.name) }));
    const right = (after[suite]?.items ?? []).map((item) => ({ ...item, key: plain(item.name) }));
    const lost = [];
    const broken = [];
    for (const item of left) {
      const at = right.findIndex(({ key }) => key === item.key);
      if (at < 0) {
        lost.push(item.name);
        continue;
      }
      const [same] = right.splice(at, 1);
      if (item.passed && !same.passed) broken.push(item.name);
    }
    if (lost.length || right.length || broken.length) found.push({ suite, lost, added: right.map(({ name }) => name), broken });
  }
  return found;
}

function main([before, after]) {
  const read = (files) => files.split(",").map((file) => JSON.parse(readFileSync(file, "utf8")));
  const [left, right] = [read(before), read(after)];
  const minutes = (records) => records.map(({ started, ended }) => `${((Date.parse(ended) - Date.parse(started)) / 60000).toFixed(1)}分`).join("、");
  const count = (suites) => `${Object.keys(suites).length}本、${Object.values(suites).flatMap(({ items }) => items).length}項目、延べ${Object.values(suites).reduce((sum, { seconds }) => sum + seconds, 0)}秒`;
  const [a, b] = [join(left), join(right)];
  console.log(`前: ${count(a)}（${minutes(left)}）\n後: ${count(b)}（${minutes(right)}）`);
  const found = compare(a, b);
  for (const { suite, lost, added, broken } of found) {
    console.log(suite);
    lost.forEach((name) => console.log(`  － ${name}`));
    added.forEach((name) => console.log(`  ＋ ${name}`));
    broken.forEach((name) => console.log(`  ✖ ${name}`));
  }
  console.log(found.length ? `差のある確認: ${found.length}本` : "項目の差なし");
  process.exitCode = found.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
