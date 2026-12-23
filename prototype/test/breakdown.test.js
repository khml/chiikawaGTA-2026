import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { breakdown } from "../breakdown.mjs";

const files = globSync(fileURLToPath(new URL("../../assets/models/*.glb", import.meta.url))).sort();
const models = new Map(files.map((file) => [basename(file), readFileSync(file)]));
const CODE = "console.log('ちいかわ');";

test("内訳は、プログラムとモデルの形、動き、絵、説明に分かれ、どれも空ではない", () => {
  const parts = breakdown(CODE, models);
  assert.deepEqual(Object.keys(parts), ["プログラム", "モデルの形", "モデルの動き", "モデルの絵", "モデルの説明"]);
  for (const [kind, kib] of Object.entries(parts)) assert.ok(kib > 0, kind);
});
