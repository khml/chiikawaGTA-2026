import assert from "node:assert/strict";
import { test } from "node:test";
import { eachCovered } from "../src/snowy-ground.js";

const covered = (corners, cells = 8) => {
  const found = [];
  eachCovered(corners.map(([x, z]) => ({ x, z })), cells, (cell) => found.push(cell));
  return found.sort((a, b) => a - b);
};

test("屋根の三角形の内側にあるますだけが、覆われる", () => {
  assert.deepEqual(covered([[0, 0], [3, 0], [0, 3]]), [0, 1, 2, 8, 9, 16]);
});

test("三角形の向きが逆でも、同じますが覆われる", () => {
  assert.deepEqual(covered([[0, 0], [0, 3], [3, 0]]), covered([[0, 0], [3, 0], [0, 3]]));
});

test("地図からはみ出した屋根は、はみ出した分を捨てる", () => {
  assert.deepEqual(covered([[-9, -9], [30, -9], [-9, 30]], 2), [0, 1, 2, 3]);
});

test("真上から見て線になる壁は、何も覆わない", () => {
  assert.deepEqual(covered([[1, 1], [5, 1], [3, 1]]), []);
});
