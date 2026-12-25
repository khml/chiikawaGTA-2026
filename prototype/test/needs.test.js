import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const NEEDS = fileURLToPath(new URL("../needs.mjs", import.meta.url));

/** 部品の一覧と、入っている部品の版だけを置いたフォルダー。 */
function machineWith(installed) {
  const folder = mkdtempSync(join(tmpdir(), "chiikawa-needs-"));
  const put = (path, value) => {
    mkdirSync(join(folder, path, ".."), { recursive: true });
    writeFileSync(join(folder, path), JSON.stringify(value));
  };
  put("package.json", { engines: { node: ">=22" }, machine: { chrome: "1", apt: ["libnss3"] } });
  put("package-lock.json", { packages: {
    "": {}, "node_modules/typescript": { version: "7.1.2" }, "node_modules/three": { version: "0.188.0" },
    "node_modules/other-os": { version: "1.0.0", optional: true },
  } });
  for (const [name, version] of Object.entries(installed)) put(`node_modules/${name}/package.json`, { version });
  return folder;
}
const check = (folder, ...flags) => spawnSync(process.execPath, [NEEDS, ...flags, folder], { encoding: "utf8", env: { ...process.env, CHROME: "", HOME: folder } });

test("一覧の部品がそろっていれば、何も言わずに試験へ進める。別のOS用の部品は、なくてよい", () => {
  const { status, stderr } = check(machineWith({ typescript: "7.1.2", three: "0.188.0" }));
  assert.deepEqual([status, stderr], [0, ""]);
});

test("部品が無いか、版が違うと、その名前を出して止まる", () => {
  const { status, stderr } = check(machineWith({ three: "0.187.0" }));
  assert.equal(status, 2);
  assert.match(stderr, /typescript 7\.1\.2（入っていない）/);
  assert.match(stderr, /three 0\.188\.0（入っているのは 0\.187\.0）/);
});

test("ブラウザの確認では、決まった版の Chrome が無いことも知らせる", () => {
  const folder = machineWith({ typescript: "7.1.2", three: "0.188.0" });
  const { status, stderr } = check(folder, "--browser");
  assert.equal(status, 2);
  assert.match(stderr, /Chrome 1（見つからない/);
});
