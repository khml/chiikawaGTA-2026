import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { breakdown, pack, unpack } from "../pack.mjs";

const files = globSync(fileURLToPath(new URL("../../assets/models/*.glb", import.meta.url))).sort();
const models = new Map(files.map((file) => [basename(file), readFileSync(file)]));
const CODE = "console.log('ちいかわ');";

test("詰めて戻したモデルは、すべて元と1バイトも違わない", () => {
  const restored = unpack(pack(CODE, models)).models;
  assert.ok(models.size > 0);
  assert.deepEqual(Object.keys(restored), [...models.keys()]);
  for (const [name, glb] of models) assert.ok(glb.equals(restored[name]), name);
});

test("詰めて戻したプログラムは、日本語も元のまま", () => {
  assert.equal(unpack(pack(CODE, models)).code, CODE);
});

test("戻す関数は、HTMLへ文字列で埋め込んでも動く", () => {
  const embedded = new Function(`return ${unpack}`)();
  assert.equal(embedded(pack(CODE, models)).code, CODE);
});

test("元に戻せない作りのモデルは、詰めずに知らせる", () => {
  const [glb] = models.values();
  const extended = Buffer.concat([glb, Buffer.from("extra")]);
  assert.throws(() => pack(CODE, new Map([["odd.glb", extended]])), /odd\.glb/);
});

test("内訳は、プログラムとモデルの形、動き、絵、説明に分かれ、どれも空ではない", () => {
  const parts = breakdown(CODE, models);
  assert.deepEqual(Object.keys(parts), ["プログラム", "モデルの形", "モデルの動き", "モデルの絵", "モデルの説明"]);
  for (const [kind, kib] of Object.entries(parts)) assert.ok(kib > 0, kind);
});
