import assert from "node:assert/strict";
import { test } from "node:test";
import { compare, join } from "../e2e/record.mjs";

const suite = (...items) => ({ seconds: 1, items: items.map(([name, passed = true]) => ({ name, passed })) });

test("同じ項目がそろっていれば、差はない", () => {
  assert.deepEqual(compare({ car: suite(["走る"], ["止まる"]) }, { car: suite(["止まる"], ["走る"]) }), []);
});

test("測った値だけが違う項目は、同じ項目とみなす", () => {
  assert.deepEqual(compare({ budget: suite(["昼は1.2倍以下（0.79倍、285回）"]) }, { budget: suite(["昼は1.2倍以下（0.8倍、290回）"]) }), []);
});

test("減った項目、増えた項目、不合格に変わった項目を、確認ごとに示す", () => {
  assert.deepEqual(compare({ car: suite(["走る"], ["止まる"]) }, { car: suite(["走る", false], ["曲がる"]) }),
    [{ suite: "car", lost: ["止まる"], added: ["曲がる"], broken: ["走る"] }]);
});

test("同じ名前の項目が2つから1つに減ると、減ったと示す", () => {
  assert.deepEqual(compare({ car: suite(["走る"], ["走る"]) }, { car: suite(["走る"]) })[0].lost, ["走る"]);
});

test("流さなかった確認は、すべての項目が減ったと示す", () => {
  assert.deepEqual(compare({ car: suite(["走る"]) }, {})[0].lost, ["走る"]);
});

test("2台の結果に同じ確認があると、まとめずに知らせる", () => {
  assert.throws(() => join([{ suites: { car: suite() } }, { suites: { car: suite() } }]), /car/);
});
