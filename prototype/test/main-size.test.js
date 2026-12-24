import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// 進行役に遊びの中身が戻ると、並行して作る変更がここでぶつかる
test("起動と組み立ての main.js は300行以下に収まる", () => {
  const lines = readFileSync(new URL("../src/main.js", import.meta.url), "utf8").trimEnd().split("\n").length;
  assert.ok(lines <= 300, `${lines}行`);
});
