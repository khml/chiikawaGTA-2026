import assert from "node:assert/strict";
import { test } from "node:test";
import { nearest } from "../src/action.js";

test("行動ボタンは、重なった相手のうちいちばん近いものに働き、同じ近さなら先の相手を選ぶ", () => {
  const [car, client, offer] = [{ gap: 1, car: true }, { gap: 0.6, client: true }, { gap: 1, offer: true }];
  assert.equal(nearest(car, client, offer), client);
  assert.equal(nearest(car, undefined, offer), car);
  assert.equal(nearest(false, undefined, offer), offer);
  assert.equal(nearest(false, undefined, null), undefined);
});
