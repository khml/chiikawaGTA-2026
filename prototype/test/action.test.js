import assert from "node:assert/strict";
import { test } from "node:test";
import { footTargetOf, jumpActionOf, nearest } from "../src/action.ts";
import { VILLAGER_RADIUS } from "../src/villagers.ts";

test("行動ボタンは、重なった相手のうちいちばん近いものに働き、同じ近さなら先の相手を選ぶ", () => {
  const [car, client, offer] = [{ gap: 1, car: true }, { gap: 0.6, client: true }, { gap: 1, offer: true }];
  assert.equal(nearest(car, client, offer), client);
  assert.equal(nearest(car, undefined, offer), car);
  assert.equal(nearest(false, undefined, offer), offer);
  assert.equal(nearest(false, undefined, null), undefined);
});

test("停めた車、依頼の住人、町の車は、どれも縁までの近さで取り合う", () => {
  const position = { x: 0, z: 0 };
  const car = (gap) => ({ distanceTo: () => gap });
  const client = (distance) => ({ x: distance, z: 0 });
  const picked = (targets) => Object.keys(footTargetOf(position, targets))[0];
  const near = 1 - VILLAGER_RADIUS / 2;
  assert.equal(picked({ car: car(near), client: client(1), offer: { gap: 1 } }), "client");
  assert.equal(picked({ car: car(0.5), client: client(1), offer: { gap: 1 } }), "car");
  assert.equal(picked({ car: car(1), client: client(1.5), offer: { gap: 0.5 } }), "offer");
  assert.equal(picked({ car: car(1), stage: { gap: 0.2 } }), "stage");
  assert.equal(footTargetOf(position, {}), undefined);
});

test("ジャンプのボタンは、役目を持つ遊びの間だけ替わり、運転中と部屋の中では替わらない", () => {
  const action = { label: "つつく", use() {} };
  const outside = { driving: null, indoors: false };
  assert.equal(jumpActionOf({ play: { action } }, outside), action);
  assert.equal(jumpActionOf({ play: {} }, outside), null);
  assert.equal(jumpActionOf({ play: null }, outside), null);
  assert.equal(jumpActionOf({ play: { action } }, { driving: {}, indoors: false }), null);
  assert.equal(jumpActionOf({ play: { action } }, { driving: null, indoors: true }), null);
});
