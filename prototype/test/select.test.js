import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { SUITES } from "../e2e/run.mjs";
import { atLevel, choose, estimate, LISTED, parse, recommend, related, tagsOf } from "../e2e/select.mjs";

const names = (suites) => suites.map(({ name }) => name);
const kinds = (suites) => [...new Set(suites.map((suite) => tagsOf(suite).kind))].sort();
const run = (line, changed = []) => choose(SUITES, parse(line.split(" ").filter(Boolean)), changed);
const near = (...paths) => related(SUITES, paths);

test("「しない」は何も走らせず、「計算だけ」はブラウザを使わない", () => {
  assert.deepEqual(atLevel(SUITES, "none"), { unit: false, suites: [], unknown: [] });
  assert.deepEqual(atLevel(SUITES, "unit"), { unit: true, suites: [], unknown: [] });
});

test("「さっと」は、計算のテストと、車、依頼、スマートフォン1画面だけを走らせる", () => {
  const { unit, suites } = atLevel(SUITES, "quick");
  assert.ok(unit);
  assert.deepEqual(names(suites), ["car", "mission", "touch-390x844"]);
});

test("「関係分」は、「さっと」と、変えたファイルに関わる確認を走らせる", () => {
  const { unit, suites } = atLevel(SUITES, "related", ["prototype/src/room.ts"]);
  assert.ok(unit);
  assert.deepEqual(kinds(suites), ["car", "decor", "mission", "room", "rooms", "touch"]);
  assert.deepEqual(names(suites).filter((name) => name.startsWith("touch")), ["touch-390x844"]);
});

test("「全件」は、一覧にあるすべての確認を走らせる", () => {
  assert.deepEqual(run("--level 全件").suites, SUITES);
  assert.deepEqual(run("--level all").skipped, []);
});

test("確認の名前は重ならず、どれにも種類と画面の札が付く", () => {
  assert.equal(new Set(names(SUITES)).size, SUITES.length);
  for (const suite of SUITES) {
    const { kind, screen } = tagsOf(suite);
    assert.ok(kind && !kind.includes("/"), suite.name);
    assert.match(screen, /^(pc|\d+x\d+)$/);
  }
});

test("車を変えると車と町の車の確認が、エリアを変えるとそのエリアの確認がすべて選ばれる", () => {
  assert.ok(["car", "traffic"].every((name) => names(near("prototype/src/car.js").suites).includes(name)));
  const beach = near("prototype/src/areas/beach/view.js").suites;
  assert.deepEqual(beach, SUITES.filter(({ name }) => /-beach(-|$)/.test(name)));
});

test("確認の中身を変えると、その確認が選ばれる", () => {
  assert.deepEqual(kinds(near("prototype/e2e/shop.mjs").suites), ["shop"]);
});

test("広く関わるファイルを変えると、あとから足した種類も選び、長い通しの遊びは選ばない", () => {
  const added = [...SUITES, { name: "new-kind" }];
  const { suites } = related(added, ["prototype/src/main.js"]);
  assert.ok(names(suites).includes("new-kind"));
  assert.deepEqual(kinds(suites).filter((kind) => ["play", "area", "errand"].includes(kind)), []);
});

test("1つ変えただけで200本以上を呼ぶファイルは、15件以下", () => {
  // 試験用の仮想マシンには git の記録を送らないので、フォルダーから数える
  const root = join(import.meta.dirname, "../..");
  const below = (folder) => readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name).slice(root.length + 1));
  const top = readdirSync(join(root, "prototype"), { withFileTypes: true }).filter((entry) => entry.isFile()).map(({ name }) => `prototype/${name}`);
  const files = [...top, ...["src", "e2e", "test", "measure", "deploy"].flatMap((name) => below(`prototype/${name}`)), ...below("assets")];
  const wide = files.filter((path) => related(SUITES, [path]).suites.length >= 200);
  assert.ok(files.length > 300, `${files.length}`);
  assert.ok(wide.length <= 15, wide.join(" "));
});

test("選び方の一覧には、実在する確認の種類と名前だけがある", () => {
  const known = new Set(SUITES.flatMap((suite) => [suite.name, tagsOf(suite).kind]));
  assert.deepEqual(LISTED.filter((word) => !known.has(word)), []);
});

test("町の置き方や景色のもとを変えると、7つの町を1度ずつ見る", () => {
  for (const file of ["layout.ts", "scenery.ts", "area-sizes.ts", "style.js", "coarse.js", "piecemeal.ts", "near-walls.ts", "areas/index.js"]) {
    const picked = related(SUITES, [`prototype/src/${file}`]).suites.map(({ name }) => name);
    for (const { id } of Object.values(AREAS)) assert.ok(picked.includes(id === "meadow" ? "wide" : `area-${id}`), `${file} ${id}`);
  }
});

test("文書とテストだけの変更では、ブラウザの確認を選ばず、結び付かないファイルにも数えない", () => {
  assert.deepEqual(near("docs/roadmap.md", "tickets/0001_a.txt", "prototype/README.md", "prototype/test/car.test.js",
    "prototype/src/areas/beach/area.test.js"), { suites: [], unknown: [] });
});

test("どの確認にも結び付かないファイルは、名前を返す", () => {
  const { suites, unknown } = near("prototype/src/new-thing.js", "prototype/src/car.js");
  assert.deepEqual(unknown, ["prototype/src/new-thing.js"]);
  assert.ok(suites.length);
});

test("いまあるゲームのファイルは、すべて何かの確認に結び付く", () => {
  const files = readdirSync(new URL("../src/", import.meta.url), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.parentPath.includes("_template"))
    .map((entry) => `${entry.parentPath.replace(/^.*prototype\/src\/?/, "prototype/src/")}/${entry.name}`.replace("//", "/"));
  assert.ok(files.length > 40);
  assert.deepEqual(near(...files).unknown, []);
});

test("段階を指定しないと関係分になる", () => {
  const changed = ["prototype/src/shop.ts"];
  assert.deepEqual(run("", changed), run("--level 関係分", changed));
});

test("名前の一部だけを指定すると、これまでどおり、その名前を含む確認だけを走らせる", () => {
  const { unit, suites } = run("touch night");
  assert.equal(unit, false);
  assert.deepEqual(suites, SUITES.filter(({ name }) => name.includes("touch") || name.includes("night")));
});

test("種類と画面の札で絞れ、段階と組み合わせると、その段階の中で絞る", () => {
  assert.deepEqual(names(run("--kind night --screen 390x844").suites), ["night-390x844"]);
  assert.deepEqual(names(run("--level さっと --screen pc").suites), ["car", "mission"]);
});

test("走らせない確認は、残りのすべてとして返る", () => {
  const { suites, skipped } = run("car");
  assert.deepEqual(names([...suites, ...skipped]).sort(), names(SUITES).sort());
});

test("知らない指定、知らない段階、当てはまらない名前は、黙って進めずに止める", () => {
  assert.throws(() => run("--shot"), /知らない指定/);
  assert.throws(() => run("--level へん"), /知らない段階/);
  assert.throws(() => run("--kind"), /値がありません/);
  assert.throws(() => run("ありえない名前"), /該当する確認がありません/);
});

test("おすすめは、文書だけなら「しない」、テストだけなら「計算だけ」、ゲームを変えたら「関係分」", () => {
  assert.equal(recommend([]), "none");
  assert.equal(recommend(["docs/roadmap.md", "prototype/README.md"]), "none");
  assert.equal(recommend(["prototype/test/car.test.js"]), "unit");
  assert.equal(recommend(["docs/roadmap.md", "prototype/src/car.js"]), "related");
});

test("時間の目安は、記録がなければ不明、一部だけなら不明の本数を添える", () => {
  const suites = [{ name: "a" }, { name: "b" }];
  assert.equal(estimate(suites, {}, 2), "不明");
  assert.equal(estimate(suites, { a: 600 }, 2), "約5分と、不明1本");
  assert.equal(estimate(suites, { a: 600, b: 600 }, 2), "約10分");
  assert.equal(estimate([], {}, 2), "0分");
});

test("表示と操作だけを見る確認には、同じ流れの全部を行うスマートフォンの画面がある", () => {
  const briefs = SUITES.filter(({ brief }) => brief);
  assert.deepEqual([...new Set(briefs.map(({ file }) => file))].sort(), ["night", "notice", "photo", "quests", "route", "save", "works"]);
  for (const { name, file } of briefs) {
    assert.ok(SUITES.some((suite) => suite.file === file && suite.phone && !suite.brief), name);
  }
});
