import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { SUITES } from "../e2e/catalog.mjs";
import { related } from "../e2e/select.mjs";
import { townTemplate } from "../feature-files.mjs";

test("遊びの画面は元の優先順で入り、縦持ちの指定は縦のときだけ効く", () => {
  const html = townTemplate();
  assert.ok(!html.includes("/* features:"));
  assert.match(html, /\.sheet button:disabled[^}]+\}[\s\S]*#stories p\.line[\s\S]*#garage \.choices[\s\S]*\.panel\[hidden\]/);
  assert.match(html, /@media \(orientation: portrait\) \{(?:[^{}]|\{[^{}]*\})*body\.touch #garage \{/);
  for (const [id, file] of [["stories", "sheet"], ["garage", "portrait"], ["garage", "style"]]) {
    const picked = related(SUITES, [`prototype/src/features/${id}/${file}.css`]);
    assert.deepEqual(picked.suites, SUITES.filter((suite) => suite.file === id));
    assert.deepEqual(picked.unknown, []);
  }
});

test("共用の一覧に1行足せば、遊びの画面と専用の確認が読み込まれ、関係分でも選ばれる", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "town-feature-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const from = (path) => import(pathToFileURL(join(root, path)));
  const project = join(import.meta.dirname, "..");
  // 実際の一覧と選択処理を、ほかのテストや開発中の町から切り離して試す。
  for (const file of ["src", "e2e", "feature-files.mjs", "package.json"]) {
    cpSync(join(project, file), join(root, file), { recursive: true });
  }
  symlinkSync(join(project, "node_modules"), join(root, "node_modules"), "dir");
  const folder = join(root, "src/features/stamp");
  mkdirSync(folder);
  writeFileSync(join(folder, "index.js"), `export function create(town) {
    const button = document.createElement("button");
    button.id = "stamp";
    button.onclick = () => town.count++;
    document.body.append(button);
    return { id: "stamp" };
  }`);
  writeFileSync(join(folder, "style.css"), "#stamp { color: green; }\n");
  writeFileSync(join(folder, "e2e.mjs"), `
    import { byScreen, PHONES } from "../../../e2e/screens.mjs";
    export const checks = {
      files: [/^prototype\\/src\\/town\\/status\\.js$/],
      suites: byScreen("stamp", [undefined, PHONES[0]]),
    };
    export default async function ({ ok }) { await ok("印のボタンがある", "!!document.querySelector('button#stamp')"); }
  `);
  const list = join(root, "src/features/index.js");
  const before = readFileSync(list, "utf8");
  const line = '  async function stamp(town) { return (await import("./stamp/index.js")).create(town); },\n';
  const after = before.replace("  towerSettle,\n", line + "  towerSettle,\n");
  assert.equal(after.split("\n").length, before.split("\n").length + 1);
  writeFileSync(list, after);

  // ここで確かめるのは遊びの起動。モデルの展開はビルドの仕事なので、Nodeには空のモデルを渡す。
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      return specifier.endsWith(".glb") ? { url: "data:text/javascript,export default null", shortCircuit: true } : next(specifier, context);
    },
  });
  t.after(() => hooks.deregister());
  const { FEATURES } = await from("src/features/index.js");
  let button;
  globalThis.document = { createElement: () => ({}), body: { append: (item) => { button = item; } } };
  t.after(() => { delete globalThis.document; });
  const town = { count: 0 };
  const createStamp = FEATURES.find((create) => create.name === "stamp");
  assert.equal((await createStamp(town)).id, "stamp");
  button.onclick();
  assert.equal(town.count, 1);
  assert.equal(button.id, "stamp");
  assert.match((await from("feature-files.mjs")).townTemplate(), /#stamp \{ color: green; \}/);

  const { SUITES: added } = await from("e2e/catalog.mjs");
  const { related: pick, tagsOf } = await from("e2e/select.mjs");
  assert.deepEqual(added.slice(0, -2), SUITES);
  const own = added.slice(-2);
  assert.deepEqual(own.map(tagsOf), [{ kind: "stamp", screen: "pc" }, { kind: "stamp", screen: "390x844" }]);
  for (const file of ["index.js", "e2e.mjs", "style.css"]) {
    assert.deepEqual(pick(added, [`prototype/src/features/stamp/${file}`]), { suites: own, unknown: [] });
  }
  assert.deepEqual(pick(added, ["prototype/src/town/status.js"]).suites.slice(-2), own);
  assert.equal(typeof (await from(`e2e/${own[0].file}.mjs`)).default, "function");
});
