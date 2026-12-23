import assert from "node:assert/strict";
import { test } from "node:test";
import { BOOKS } from "../src/books.js";

test("棚の本は8冊で、どれも80〜160文字の違う話", () => {
  assert.equal(BOOKS.length, 8);
  assert.equal(new Set(BOOKS.map(({ id }) => id)).size, 8);
  assert.equal(new Set(BOOKS.map(({ title }) => title)).size, 8);
  for (const { title, text } of BOOKS) assert.ok(text.length >= 80 && text.length <= 160, `${title} ${text.length}`);
});
