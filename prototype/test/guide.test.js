import assert from "node:assert/strict";
import { test } from "node:test";
import { Tips, TIP_SECONDS } from "../src/guide.js";

const none = new Set();

test("始めの案内は、歩く、視点を回す、近づけるの3つを出す", () => {
  assert.deepEqual(new Tips().update(0.1, "foot", none), ["walk", "look", "zoom"]);
});

test("した操作の案内から消える", () => {
  const tips = new Tips();
  assert.deepEqual(tips.update(0.1, "foot", new Set(["walk"])), ["look", "zoom"]);
});

test("操作しなくても、10秒たつと消える", () => {
  const tips = new Tips();
  assert.equal(tips.update(TIP_SECONDS - 0.1, "foot", none).length, 3);
  assert.deepEqual(tips.update(0.2, "foot", none), []);
});

test("初めて車に乗ると運転の案内が出て、降りて乗り直しても繰り返さない", () => {
  const tips = new Tips();
  tips.update(0.1, "foot", none);
  assert.deepEqual(tips.update(0.1, "car", none), ["forward", "back"]);
  assert.deepEqual(tips.update(0.1, "foot", none), []);
  assert.deepEqual(tips.update(0.1, "car", none), []);
});
