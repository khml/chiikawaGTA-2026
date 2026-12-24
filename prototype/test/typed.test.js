import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const SCREEN = /\b(document|window|localStorage|requestAnimationFrame|innerWidth)\b/;

const files = new Map(readdirSync(SRC, { recursive: true })
  .filter((name) => /\.[jt]s$/.test(name) && !name.endsWith(".test.js"))
  .map((name) => {
    const code = readFileSync(join(SRC, name), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
    const uses = [...code.matchAll(/^\s*(?:import|export)\s+(?!type\s)[^;]*?from\s*"([^"]+)"/gm)].map(([, path]) => path);
    return [name, {
      near: uses.filter((path) => path.startsWith(".")).map((path) => join(dirname(name), path)),
      drawn: SCREEN.test(code) || uses.some((path) => path === "three" || path.startsWith("three/") || path.endsWith(".glb")),
    }];
  }));

/** 自分か、読み込む先のどれかが、画面か three.js か、見た目のモデルを使うか。 */
function onScreen(name, passed = new Set()) {
  if (passed.has(name) || !files.has(name)) return false;
  passed.add(name);
  const { drawn, near } = files.get(name);
  return drawn || near.some((path) => onScreen(path, passed));
}

test("画面、three.js、見た目のモデルに頼らない計算のファイルは、すべてTypeScriptで書いてある", () => {
  const plain = [...files.keys()].filter((name) => !onScreen(name));
  assert.ok(plain.length > 80, `${plain.length}`);
  assert.deepEqual(plain.filter((name) => name.endsWith(".js")), []);
});

test("型の点検で、誤りが1件も出ない", () => {
  const { status, stdout } = spawnSync("npm", ["run", "--silent", "typecheck"], { cwd: join(SRC, ".."), encoding: "utf8" });
  assert.equal(status, 0, stdout);
});
