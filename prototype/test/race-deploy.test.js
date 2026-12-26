import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("レースの測定版だけが同じアプリの入口で自動測定し、通常版と町の配布は変わらない", (t) => {
  const root = mkdtempSync(join(tmpdir(), "race-deploy-"));
  t.after(() => rmSync(root, { recursive: true }));
  for (const dir of ["deploy", "dist/race-site", "dist/site", "bin"]) mkdirSync(join(root, dir), { recursive: true });
  for (const file of ["deploy.sh", "Dockerfile", "nginx.conf"]) {
    copyFileSync(new URL(`../deploy/${file}`, import.meta.url), join(root, "deploy", file));
  }
  writeFileSync(join(root, "dist/race-site/index.html"), "race");
  writeFileSync(join(root, "dist/race-site/bench.html"), "race benchmark");
  writeFileSync(join(root, "dist/site/index.html"), "<head><title>town</title>");

  // 実際の配布先に送らず、渡すアプリ名と入口の中身だけを調べる
  const stub = (name, body) => writeFileSync(join(root, "bin", name), "#!/bin/bash\n" + body, { mode: 0o755 });
  stub("npm", "exit 0");
  stub("git", "exit 0");
  stub("apcli", 'set -eu\necho "$6"\ntest "$7" = --dir\ncat "$8/site/index.html"');
  const pack = (...args) => execFileSync("bash", [join(root, "deploy/deploy.sh"), ...args, "test"], {
    env: { PATH: join(root, "bin") + ":/usr/bin:/bin", TMPDIR: root, BENCH: "sharp" },
    encoding: "utf8",
  }).split("\n").slice(1);
  assert.deepEqual(pack("--race", "--bench"), ["kusahara-gp", "race benchmark"]);
  assert.deepEqual(pack("--bench", "--race"), ["kusahara-gp", "race benchmark"]);
  assert.deepEqual(pack("--race"), ["kusahara-gp", "race"]);
  assert.equal(readFileSync(join(root, "dist/race-site/index.html"), "utf8"), "race");
  const [townBench, page] = pack("--bench");
  assert.equal(townBench, "chiikawagta-bench");
  assert.match(page, /#bench=sharp/);
  assert.deepEqual(pack(), ["chiikawagta", "<head><title>town</title>"]);
});
