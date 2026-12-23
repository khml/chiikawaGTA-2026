import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOIL, BOIL_LIMIT, LARGE_EVERY, LIMIT, RamenShift, SHIFT_SECONDS, SOUPS, TOPPINGS,
} from "../src/areas/forest/ramen.ts";
import { VILLAGER_LOOKS } from "../src/villagers.ts";

/** 乱数の代わり。毎回同じ並びを返す。 */
const dice = (seed = 1) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const start = (money = 500) => {
  const wallet = { money };
  return { wallet, shift: new RamenShift(wallet, dice()) };
};

/** 注文のラーメンを作って出す。wrong でスープか具を間違え、boil でゆでる秒数を変える。 */
function cook(shift, { wrong, boil = shift.boilRange.from + 0.1 } = {}) {
  const { soup, toppings } = shift.order;
  shift.chooseSoup(wrong === "soup" ? SOUPS.find((s) => s !== soup) : soup);
  shift.pressNoodle();
  shift.update(boil);
  shift.pressNoodle();
  const picked = wrong === "topping"
    ? [TOPPINGS.find((t) => !toppings.includes(t)), ...toppings.slice(1)]
    : toppings;
  picked.forEach((t) => shift.toggle(t));
  return shift.serve();
}

test("注文は、3つのスープから1つと、違う具2つ", () => {
  const { shift } = start();
  assert.ok(SOUPS.includes(shift.order.soup));
  assert.equal(new Set(shift.order.toppings).size, 2);
  assert.ok(shift.order.toppings.every((t) => TOPPINGS.includes(t)));
});

test("注文どおりでゆで加減もよいと、50円もらえる", () => {
  const { wallet, shift } = start();
  assert.deepEqual(cook(shift), { correct: true, pay: 50 });
  assert.equal(wallet.money, 550);
});

test("ゆで足りなくても、ゆですぎても、注文どおりなら40円もらえる", () => {
  for (const boil of [0.5, BOIL.normal.to + 0.5]) {
    assert.deepEqual(cook(start().shift, { boil }), { correct: true, pay: 40 });
  }
});

test("スープか具を間違えた1杯は0円で、お金は減らず、次の注文へ進む", () => {
  for (const wrong of ["soup", "topping"]) {
    const { wallet, shift } = start();
    assert.deepEqual(cook(shift, { wrong }), { correct: false, pay: 0 });
    assert.equal(wallet.money, 500);
    assert.deepEqual([shift.bowls, shift.served, shift.step], [1, 0, "soup"]);
  }
});

test("具は入れる順を問わず、入れ直せて、注文の数より多くは入らない", () => {
  const { shift } = start();
  const { soup, toppings } = shift.order;
  shift.chooseSoup(soup);
  shift.pressNoodle();
  shift.pressNoodle();
  const extra = TOPPINGS.find((t) => !toppings.includes(t));
  shift.toggle(extra);
  shift.toggle(extra);
  [...toppings].reverse().forEach((t) => shift.toggle(t));
  shift.toggle(extra);
  assert.deepEqual([...shift.toppings].sort(), [...toppings].sort());
  assert.equal(shift.serve().correct, true);
});

test("手順を飛ばしては出せない", () => {
  const { shift } = start();
  shift.pressNoodle();
  shift.toggle(TOPPINGS[0]);
  assert.equal(shift.serve(), null);
  assert.deepEqual([shift.step, shift.boil, shift.toppings], ["soup", null, []]);
});

test("3杯続けて注文どおりに出すと、次から具が3つになり、1杯が10円増える", () => {
  const { shift } = start();
  for (let i = 0; i < 3; i++) {
    assert.equal(shift.order.toppings.length, 2);
    cook(shift);
  }
  assert.equal(new Set(shift.order.toppings).size, 3);
  assert.equal(cook(shift).pay, 60);
  assert.equal(shift.order.toppings.length, 3);
});

test("具が3つのときに間違えると、具は2つに戻る", () => {
  const { shift } = start();
  for (let i = 0; i < 3; i++) cook(shift);
  cook(shift, { wrong: "soup" });
  assert.equal(shift.order.toppings.length, 2);
  assert.equal(cook(shift).pay, 50);
});

test("どれだけ速く作っても、1回の報酬は360円まで", () => {
  const { wallet, shift } = start(0);
  for (let i = 0; i < 30; i++) cook(shift);
  assert.equal(LIMIT, 360);
  assert.deepEqual([shift.earned, wallet.money], [360, 360]);
});

test("ときどき食いしん坊が来て大盛りを頼み、大盛りは長くゆでるとちょうどになる", () => {
  const { shift } = start();
  for (let i = 1; i < LARGE_EVERY; i++) {
    assert.equal(shift.order.large, false);
    assert.notEqual(shift.order.guest, "gourmet");
    cook(shift);
  }
  assert.deepEqual([shift.order.guest, shift.order.large], ["gourmet", true]);
  assert.equal(cook(shift, { boil: BOIL.normal.from + 0.1 }).pay, 50);
  for (let i = 1; i < LARGE_EVERY; i++) cook(shift, { wrong: "soup" });
  assert.equal(cook(shift, { boil: BOIL.large.from + 0.1 }).pay, 50);
});

test("お客さんの姿は、町の住人の姿で、料理番ではない", () => {
  const { shift } = start();
  for (let i = 0; i < 12; i++) {
    assert.ok(VILLAGER_LOOKS.includes(shift.order.guest));
    assert.notEqual(shift.order.guest, "cook");
    cook(shift);
  }
});

test("麺は、上げるまでゆで加減が進み、上げたあとは変わらない", () => {
  const { shift } = start();
  shift.chooseSoup(shift.order.soup);
  shift.pressNoodle();
  assert.equal(shift.doneness, "かため");
  shift.update(BOIL.normal.from);
  assert.equal(shift.doneness, "ちょうど");
  shift.update(30);
  assert.deepEqual([shift.doneness, shift.boil], ["のびた", BOIL_LIMIT]);
  shift.pressNoodle();
  assert.equal(shift.boiled, "のびた");
});

test("90秒で終わり、作りかけは出せず、それまでの報酬は残る", () => {
  const { wallet, shift } = start(0);
  cook(shift);
  shift.chooseSoup(shift.order.soup);
  shift.update(SHIFT_SECONDS);
  assert.deepEqual([SHIFT_SECONDS, shift.step, shift.left], [90, "over", 0]);
  shift.pressNoodle();
  assert.deepEqual([shift.serve(), shift.earned, wallet.money], [null, 50, 50]);
});

test("途中でやめると、そこで終わり、それまでの報酬は残る", () => {
  const { wallet, shift } = start(0);
  cook(shift);
  shift.quit();
  shift.update(10);
  assert.deepEqual([shift.step, shift.bowls, wallet.money], ["over", 1, 50]);
});
