import assert from "node:assert/strict";
import test from "node:test";
import { collect, inspect, inspectPackage } from "./assets.mjs";

const files = collect("../prototype/dist/race-site");
const model = [...files.keys()].find((name) => name.endsWith(".glb"));

test("同じ4モデルを使う通常版と測定版を受け付ける", () => inspect(files));
test("モデルが欠けたAPKを作らない", () => {
  const missing = new Map(files);
  missing.delete(model);
  assert.throws(() => inspect(missing), /不足/);
});
test("古いスクリプトや町のページを含めない", () => {
  for (const path of ["assets/race-0123456789.js", "site/index.html"]) {
    assert.throws(() => inspect(new Map(files).set(path, Buffer.of(1))), /想定外/);
  }
});
test("名前を残したままデータが変わると検出する", () => {
  assert.throws(() => inspect(new Map(files).set(model, Buffer.of(1))), /ハッシュ/);
});
test("両方の入口が測定版、両方が通常版、または入れ替わった場合に拒否する", () => {
  for (const [normal, bench] of [["bench", "bench"], ["index", "index"], ["bench", "index"]]) {
    const pages = new Map(files).set("index.html", files.get(normal + ".html")).set("bench.html", files.get(bench + ".html"));
    assert.throws(() => inspect(pages), /入口/);
  }
});

test("HTMLの参照が一致してもハッシュのないスクリプトとモデルは拒否する", () => {
  for (const type of [".js", ".glb"]) {
    const path = [...files.keys()].find((name) => name.endsWith(type));
    const plain = path.replace(/-[0-9a-f]{10}\./, ".");
    const changed = new Map(files).set(plain, files.get(path));
    changed.delete(path);
    for (const page of ["index.html", "bench.html"]) {
      changed.set(page, Buffer.from(files.get(page).toString().replaceAll(path, plain)));
    }
    assert.throws(() => inspect(changed), /ハッシュ/);
  }
});

test("リリース用の最適化ファイルは2個の組だけを許し、町のデータや識別子が異なる最適化ファイルを拒否する", () => {
  const packed = new Map([...files].map(([name, bytes]) => ["assets/race/" + name, bytes]));
  const verify = () => inspectPackage(files, [...packed.keys()], (path) => packed.get(path));
  verify();
  packed.set("assets/dexopt/baseline.prof", Buffer.from("pro\0"));
  assert.throws(verify);
  packed.set("assets/dexopt/baseline.profm", Buffer.from("prm\0"));
  verify();
  packed.set("assets/dexopt/town.js", Buffer.of(1));
  assert.throws(verify);
  packed.delete("assets/dexopt/town.js");
  packed.set("assets/dexopt/baseline.prof", Buffer.from("html"));
  assert.throws(verify);
});
