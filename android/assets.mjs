// ビルドした版だけを許す。APK指定時は展開元と梱包後のバイト列も照合する。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

export function inspect(files) {
  const pages = ["index.html", "bench.html"];
  const expected = ["race.js", "chiikawa.glb", "hachiware.glb", "usagi.glb", "momonga.glb"];
  for (const [path, bytes] of files) {
    if (pages.includes(path)) continue;
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
    const name = expected.find((file) => "assets/" + file.replace(".", "-" + hash + ".") === path);
    assert.ok(name, "想定外の素材またはハッシュ不一致 " + path);
    expected.splice(expected.indexOf(name), 1);
    for (const page of pages) assert.ok(files.get(page)?.toString().includes('"' + path + '"'), page + " から参照されない " + path);
  }
  assert.deepEqual(expected, [], "不足した素材");
  const normal = files.get("index.html").toString();
  const bench = files.get("bench.html").toString();
  assert.ok(!normal.includes('history.replaceState(null, "", "#bench")'), "通常の入口で測定が始まる");
  assert.ok(bench.includes('history.replaceState(null, "", "#bench")') && bench.includes('.has("play")'), "測定と通常の入口が不正");
  assert.equal(bench.replace(/<\/title><script>[\s\S]*?<\/script>/, "</title>"), normal, "通常版と測定版の内容が違う");
}

export function collect(site) {
  const files = new Map();
  for (const entry of readdirSync(site, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    assert.ok(entry.isFile(), "通常のファイルだけを同梱できる");
    const path = join(entry.parentPath, entry.name);
    files.set(relative(site, path).replaceAll("\\", "/"), readFileSync(path));
  }
  return files;
}

export function inspectPackage(files, paths, read) {
  const expected = [...files.keys()].map((x) => "assets/race/" + x);
  // 署名版ではAndroidのコンパイラが起動最適化用の2ファイルも生成する。
  if (paths.includes("assets/dexopt/baseline.prof")) {
    for (const [name, magic] of [["baseline.prof", "pro\0"], ["baseline.profm", "prm\0"]]) {
      const path = "assets/dexopt/" + name;
      expected.push(path);
      assert.ok(paths.includes(path) && read(path).subarray(0, 4).toString() === magic, path);
    }
  }
  assert.deepEqual(paths.sort(), expected.sort());
  for (const [name, bytes] of files) assert.ok(read("assets/race/" + name).equals(bytes), name);
}

if (import.meta.main) {
  const [, , site, apk] = process.argv;
  const files = collect(site);
  inspect(files);
  if (apk) {
    const unzip = (...args) => execFileSync("unzip", args, { maxBuffer: 16 * 1024 * 1024 });
    const paths = unzip("-Z1", apk).toString().split("\n").filter((x) => x.startsWith("assets/"));
    inspectPackage(files, paths, (name) => unzip("-p", apk, name));
  }
  console.log("通常・測定用のHTML、スクリプト1本、モデル4個を確認", apk ?? site);
}
