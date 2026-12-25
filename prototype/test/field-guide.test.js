import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { CREATURES } from "../src/creatures.ts";
import { FURNITURE } from "../src/decor.ts";
import { openDrawer } from "../src/drawer.ts";
import { createShellWatch, FieldGuide, REWARDS } from "../src/field-guide.ts";
import { MissionBoard } from "../src/missions.ts";
import { Shop } from "../src/shop.ts";

const memory = () => {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
};
const open = (storage) => new FieldGuide(openDrawer(storage, "field-guide"));

test("見つけた生き物と数は、開き直しても残る", () => {
  const storage = memory();
  const guide = open(storage);
  assert.equal(guide.add("funa"), true);
  assert.equal(guide.add("funa"), false);
  const again = open(storage);
  assert.deepEqual([again.size, again.countOf("funa")], [1, 2]);
});

test("壊れた記録や知らない種類は捨てて、起動できる", () => {
  for (const saved of ['"x"', "3", "null", '{"found":3}', '{"found":{"nai":1,"funa":-1,"koi":"2"}}', "{こわれた"]) {
    const storage = memory();
    storage.setItem("chiikawa-town:field-guide", saved);
    assert.equal(open(storage).size, 0, saved);
  }
  assert.equal(open(null).add("funa"), true);
});

test("10種類ごとに50種類まで、まだ持っていない家具がお礼になる", () => {
  const guide = open(memory());
  const owned = new Set();
  const gifts = [];
  CREATURES.forEach(({ id }) => {
    guide.add(id);
    for (const { gift } of guide.dueRewards(owned)) {
      owned.add(gift);
      gifts.push([guide.size, gift]);
    }
  });
  assert.deepEqual(gifts, REWARDS.map(({ count, gift }) => [count, gift]));
  assert.deepEqual(REWARDS.map(({ count }) => count), [10, 20, 30, 40, 50]);
  assert.equal(guide.nextReward, null);
});

test("30種類だったころの記録は数がそのまま残り、受け取ったお礼は取り消さず二重にも渡さない", () => {
  // 山の生き物を足す前の30種類
  const later = ["tarn", "mountain", "river", "riverside", "tidepool"];
  const before = CREATURES.filter(({ place }) => !later.includes(place));
  assert.equal(before.length, 30);
  const storage = memory();
  storage.setItem("chiikawa-town:field-guide", JSON.stringify({ found: Object.fromEntries(before.map(({ id }, i) => [id, i + 1])) }));
  const guide = open(storage);
  assert.deepEqual(before.map(({ id }) => guide.countOf(id)), before.map((_, i) => i + 1));
  const owned = new Set(["fishtank", "bugcage", "shellshelf"]);
  assert.deepEqual(guide.dueRewards(owned), []);
  assert.equal(guide.nextReward.count, 40);
  for (const { id, place } of CREATURES) if (place === "tarn" || place === "mountain") guide.add(id);
  assert.deepEqual(guide.dueRewards(owned).map(({ gift }) => gift), ["starlamp"]);
});

test("40種類そろえた記録は数がそのまま残り、川の生き物を足して50種類になると、次のお礼だけをもらう", () => {
  const before = CREATURES.filter(({ place }) => !["river", "riverside", "tidepool"].includes(place));
  assert.equal(before.length, 40);
  const storage = memory();
  storage.setItem("chiikawa-town:field-guide", JSON.stringify({ found: Object.fromEntries(before.map(({ id }, i) => [id, i + 1])) }));
  const guide = open(storage);
  assert.deepEqual(before.map(({ id }) => guide.countOf(id)), before.map((_, i) => i + 1));
  const owned = new Set(["fishtank", "bugcage", "shellshelf", "starlamp"]);
  assert.deepEqual(guide.dueRewards(owned), []);
  assert.equal(guide.nextReward.count, 50);
  for (const { id } of CREATURES) guide.add(id);
  assert.deepEqual(guide.dueRewards(owned).map(({ gift }) => gift), ["miniwheel"]);
});

test("50種類そろえた記録は数がそのまま残り、磯の生き物を足しても、お礼は二重に渡さない", () => {
  const before = CREATURES.filter(({ place }) => place !== "tidepool");
  assert.equal(before.length, 50);
  const storage = memory();
  storage.setItem("chiikawa-town:field-guide", JSON.stringify({ found: Object.fromEntries(before.map(({ id }, i) => [id, i + 1])) }));
  const guide = open(storage);
  assert.deepEqual(before.map(({ id }) => guide.countOf(id)), before.map((_, i) => i + 1));
  const owned = new Set(REWARDS.map(({ gift }) => gift));
  for (const { id } of CREATURES) guide.add(id);
  assert.deepEqual([guide.size, guide.dueRewards(owned), guide.nextReward], [56, [], null]);
});

test("潮だまりで見つけた生き物は、開き直しても図鑑に残る", () => {
  const storage = memory();
  const tide = CREATURES.filter(({ place }) => place === "tidepool");
  for (const { id } of tide) open(storage).add(id);
  assert.equal(open(storage).size, tide.length);
  assert.ok(tide.length >= 4);
});

test("お礼の家具は、お店では買えず、受け取ると開き直しても持っている", () => {
  const storage = memory();
  const shop = new Shop({ money: 5000 }, 4, storage);
  for (const { gift } of REWARDS) {
    assert.equal(FURNITURE.find(({ id }) => id === gift).price, undefined, gift);
    assert.equal(shop.choose(gift, 0), null);
    shop.receive(gift);
  }
  shop.save();
  const again = new Shop({ money: 0 }, 4, storage);
  assert.ok(REWARDS.every(({ gift }) => again.owned.has(gift)));
});

test("竿は200円、網は150円で、1度だけ買える", () => {
  const wallet = { money: 1000 };
  const shop = new Shop(wallet, 4);
  assert.equal(shop.choose("rod", 0), "bought");
  assert.equal(shop.choose("net", 0), "bought");
  assert.equal(shop.choose("rod", 0), null);
  assert.equal(wallet.money, 650);
});

const beach = Object.values(AREAS).find(({ id }) => id === "beach");

function diver(title) {
  const board = new MissionBoard(beach.missions);
  board.choose(beach.missions.find((m) => m.title === title));
  board.accept();
  board.requested = board.mission;
  const watch = createShellWatch();
  const step = (dt, player) => {
    board.update(dt, { driving: false, reach: 0, ...player });
    return watch(board);
  };
  step(0, { x: 99, z: 99 });
  return { board, step, watch };
}

test("貝ひろいで拾うたびに砂浜の貝が数えられ、最後の1こも逃さない", () => {
  const { board, step } = diver("貝ひろい");
  const spots = [...board.targets];
  const picked = spots.map((spot) => step(0.1, spot));
  assert.ok(picked.every((p) => p.place === "sand" && p.count === 1));
  assert.deepEqual(picked.map((p) => p.finished), spots.map((_, i) => i === spots.length - 1));
  assert.equal(board.active, false);
  assert.equal(step(0.1, spots[0]), null);
});

test("貝もぐりでもぐって拾うと、もぐる場所の貝が数えられる", () => {
  const { board, step } = diver("貝もぐり");
  const [spot] = board.targets;
  step(0.1, spot);
  board.play.action.use();
  const picked = Array.from({ length: 30 }, () => step(0.1, spot)).filter(Boolean);
  assert.deepEqual(picked, [{ place: "dive", count: 1, finished: false }]);
});

test("貝の依頼をやめたり時間切れになったりしても、貝は増えない", () => {
  const quit = diver("貝ひろい");
  quit.board.cancel();
  assert.equal(quit.watch(quit.board), null);
  const late = diver("貝ひろい");
  assert.equal(late.step(999, { x: 99, z: 99 }), null);
});

test("ほかの依頼を進めても、貝は増えない", () => {
  const { board, step } = diver("うきわのお届け");
  assert.equal(step(0.1, board.targets[0]), null);
});
