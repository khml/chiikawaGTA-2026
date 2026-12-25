import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const GUIDES = ["towns", "places", "vehicles", "play-rules", "screens", "records", "performance", "testing", "shipping"].map((name) => `docs/${name}.md`);
const README = "prototype/README.md";
const linksIn = (path) => [...read(path).matchAll(/\]\(([^)#\s]+)[^)]*\)/g)].map(([, to]) => to).filter((to) => !/^\w+:/.test(to));

test("READMEは150行以下の入口で、話題ごとの文書すべてへ行ける", () => {
  assert.ok(read(README).split("\n").length <= 151);
  const linked = linksIn(README).map((to) => resolve(root, dirname(README), to));
  for (const guide of GUIDES) assert.ok(linked.includes(resolve(root, guide)), guide);
});

test("説明書のリンクの先と、名前を挙げたファイルが、すべてある", () => {
  const missing = [];
  for (const path of [README, ...GUIDES]) {
    for (const to of linksIn(path)) if (!existsSync(resolve(root, dirname(path), to))) missing.push(`${path}: ${to}`);
    for (const [, name] of read(path).matchAll(/`((?:src|e2e|test|measure|deploy|scripts)\/[\w./-]+)`/g)) {
      if (!existsSync(resolve(root, "prototype", name)) && !existsSync(resolve(root, name))) missing.push(`${path}: ${name}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("READMEの一覧にある見出しは、案内した文書の中にある", () => {
  for (const [, to, topics] of read(README).matchAll(/^\| \[[^\]]+\]\(\.\.\/(docs\/[\w-]+\.md)\) \| [^|]+ \| ([^|]+) \|$/gm)) {
    if (!GUIDES.includes(to)) continue;
    const headings = new Set([...read(to).matchAll(/^#{1,3} (.+)$/gm)].map(([, h]) => h));
    for (const topic of topics.split("、")) assert.ok(headings.has(topic), `${to}: ${topic}`);
  }
});
