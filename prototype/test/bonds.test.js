import assert from "node:assert/strict";
import { test } from "node:test";
import { BOND_LEVELS, createBonds } from "../src/bonds.ts";

const names = ["ちいかわ", "うさぎ"];
const drawer = (value = null) => ({ read: () => value, write: (next) => (value = structuredClone(next)) });

test("遊ぶほど仲良し度が上がり、次に開いたときも残る", () => {
  const kept = drawer();
  const bonds = createBonds(kept, names);
  assert.equal(bonds.level("うさぎ"), 0);
  assert.equal(bonds.add("うさぎ", BOND_LEVELS[1].points), 1);
  bonds.receive("acorn");
  const again = createBonds(kept, names);
  assert.equal(again.level("うさぎ"), 1);
  assert.equal(again.level("ちいかわ"), 0);
  assert.equal(again.gifts.acorn, 1);
});

test("仲良し度は、どんな値を足しても下がらない", () => {
  const bonds = createBonds(drawer(), names);
  bonds.add("うさぎ", 10);
  for (const amount of [-5, -Infinity, NaN, "3", undefined]) bonds.add("うさぎ", amount);
  assert.equal(bonds.points("うさぎ"), 10);
});

test("壊れた記録でも、はじめの状態で遊べる", () => {
  for (const broken of [42, "x", [], { points: { "うさぎ": -3 }, gifts: { acorn: "たくさん" } }]) {
    const bonds = createBonds(drawer(broken), names);
    assert.equal(bonds.points("うさぎ"), 0);
    assert.equal(bonds.gifts.acorn, 0);
  }
});
