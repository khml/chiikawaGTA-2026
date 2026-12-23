import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { BAND, earningOf, earningTable } from "../src/economy.ts";
import { GOODS } from "../src/shop.js";
import { DISHES } from "../src/meal.ts";
import { WORKS } from "../src/town-works.ts";
import { createWorld } from "../src/world.js";

const { areas } = createWorld(Object.values(AREAS));
const table = earningTable(areas);
const perMinute = table.map((row) => row.perMinute);
const typical = [...perMinute].sort((a, b) => a - b)[Math.floor(table.length / 2)];

test("すべての依頼とお手伝いの、1分あたりに稼げる額が、決めた幅に収まる", (t) => {
  assert.equal(table.length, areas.flatMap((area) => area.missions).length + 1);
  for (const { area, title, reward, seconds, yen, perMinute } of table) {
    t.diagnostic(`${area} ${title}: 報酬${reward ?? "-"} ${seconds}秒 ${yen}円 ${perMinute}円/分`);
    assert.ok(perMinute >= BAND.min && perMinute <= BAND.max, `${title} ${perMinute}円/分`);
  }
});

test("制限時間が余る依頼は、上乗せの分も稼ぎに数える", () => {
  const stages = [{ targets: [{ x: 40, z: 0 }] }];
  const mission = { title: "ためし", start: { x: 0, z: 0 }, reward: 100, stages };
  assert.deepEqual(earningOf(mission), { seconds: 30, yen: 100, perMinute: 200 });
  assert.equal(earningOf({ ...mission, seconds: 60 }).yen, 200);
});

test("お店の品と食事は、どれも10分かからずに稼げる値段", () => {
  for (const { name, price } of [...GOODS, ...Object.values(DISHES)]) assert.ok(price <= typical * 10, name);
});

test("町づくりの費用は、全部で8,000〜15,000円で、稼げる額にすると30分〜1時間", () => {
  const total = WORKS.reduce((sum, { cost }) => sum + cost, 0);
  assert.ok(total >= 8000 && total <= 15000, `${total}円`);
  const minutes = total / typical;
  assert.ok(minutes >= 30 && minutes <= 60, `${minutes.toFixed(0)}分`);
});
