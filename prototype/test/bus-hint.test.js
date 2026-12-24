// 乗り場に初めて近づいたときの、乗り方の案内。
import assert from "node:assert/strict";
import { test } from "node:test";
import { create } from "../src/features/bus-hint.ts";

/** 原点に乗り場が1つある町。said は、いま出ている知らせ。 */
function busTown({ saved = new Map(), x = 0 } = {}) {
  const spoken = [];
  const town = {
    storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    features: new Map([["bus", { stands: [{ x: 0, z: 0 }] }]]),
    leader: { position: { x, z: 0 } },
    occupied: false,
    said: null,
    say(text) {
      spoken.push(text);
      town.said = text;
    },
  };
  const hint = create(/** @type {any} */ (town));
  const step = () => hint.step(0.5, { indoors: null, paused: false });
  return { town, spoken, step, saved };
}

test("乗り場に近づくと1度だけ知らせ、読み終わったあとは、開き直しても繰り返さない", () => {
  const first = busTown();
  first.step();
  first.town.said = null;
  first.step();
  first.step();
  assert.equal(first.spoken.length, 1);

  const second = busTown({ saved: first.saved });
  second.step();
  assert.deepEqual(second.spoken, []);
});

test("ほかの知らせが出ている間は消さずに待ち、消えてから知らせる", () => {
  const { town, spoken, step } = busTown();
  town.said = "お祭り広場に着いたよ";
  step();
  assert.deepEqual(spoken, []);
  town.said = null;
  step();
  assert.equal(spoken.length, 1);
});

test("途中でほかの知らせに替わられたら、次に近づいたときに、もう一度知らせる", () => {
  const { town, spoken, step } = busTown();
  step();
  town.said = "冬の灯りの夜を開いているよ";
  step();
  assert.equal(spoken.length, 1);
  town.leader.position.x = 50;
  town.said = null;
  step();
  assert.equal(spoken.length, 1);
  town.leader.position.x = 0;
  step();
  assert.equal(spoken.length, 2);

  // 替わられたまま閉じても、次に開いたときに知らせる
  const cut = busTown();
  cut.step();
  cut.town.said = "着いたよ";
  cut.step();
  const next = busTown({ saved: cut.saved });
  next.step();
  assert.equal(next.spoken.length, 1);
});
