import assert from "node:assert/strict";
import { test } from "node:test";
import { EATING_SECONDS, MEAL_SECONDS } from "../../meal.ts";
import { Shop } from "../../shop.ts";
import { Rest, snackRefusal, SNACKS } from "./snack-bar.ts";

const open = (money) => {
  const wallet = { money };
  return { wallet, shop: new Shop(wallet, 4) };
};

test("海の家の品は3種類以上で、かき氷があり、どれも値段と効き目がある", () => {
  const items = Object.values(SNACKS);
  assert.ok(items.length >= 3);
  assert.ok(items.some(({ name }) => name === "かき氷"));
  assert.ok(items.every(({ price, effect }) => price > 0 && effect));
});

test("お金が足りないときや、運転中や水の中では、注文できない", () => {
  assert.match(snackRefusal("kakigori", 0, {}), /足りない/);
  assert.match(snackRefusal("kakigori", 999, { driving: true }), /運転中/);
  assert.match(snackRefusal("kakigori", 999, { inWater: true }), /水の中/);
  assert.equal(snackRefusal("kakigori", SNACKS.kakigori.price, {}), null);
});

test("座って食べ終えると1回だけ代金を払い、効き目を得て、立つまで座っている", () => {
  const { wallet, shop } = open(100);
  const rest = new Rest();
  rest.sit("kakigori");
  assert.equal(rest.update(EATING_SECONDS - 0.1, shop), null);
  assert.equal(wallet.money, 100);
  assert.deepEqual(rest.update(0.2, shop), { id: "kakigori", paid: true });
  assert.equal(rest.update(60, shop), null);
  assert.equal(wallet.money, 100 - SNACKS.kakigori.price);
  assert.deepEqual([shop.effect.kind, shop.effect.left], [SNACKS.kakigori.effect, MEAL_SECONDS]);
  assert.equal(rest.seated, true);
  rest.stand();
  assert.equal(rest.seated, false);
});

test("食べ終える前に立つと、代金も効き目もない", () => {
  const { wallet, shop } = open(100);
  const rest = new Rest();
  rest.sit("yakisoba");
  rest.update(1, shop);
  rest.stand();
  assert.equal(rest.update(10, shop), null);
  assert.deepEqual([wallet.money, shop.effect.kind], [100, null]);
});
