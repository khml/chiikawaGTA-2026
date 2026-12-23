import assert from "node:assert/strict";
import test from "node:test";
import { openDrawer } from "../src/drawer.ts";
import { Album } from "../src/photos.ts";
import { MAX_BYTES, openSave, packSave, readRecords, REFUSALS, replaceRecords, sealWrites, summarize } from "../src/save-file.ts";
import { Shop } from "../src/shop.ts";

/** 合わせた文字数が limit を超えると書けない、localStorageの代わり。 */
function memory(initial = {}, limit = Infinity) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    limit,
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem(key, value) {
      const used = [...map].reduce((sum, [k, v]) => (k === key ? sum : sum + k.length + v.length), 0);
      if (used + key.length + value.length > this.limit) throw new Error("QuotaExceededError");
      map.set(key, String(value));
    },
    removeItem: (key) => map.delete(key),
  };
}

const RECORDS = {
  "chiikawa-town": JSON.stringify({ money: 1200, owned: ["ribbon"] }),
  "chiikawa-town-photos": JSON.stringify({ photos: [{ id: 1, data: "data:image/jpeg;base64,AAAA" }], walls: {} }),
  "chiikawa-town-sound": "off",
  "chiikawa-town:field-guide": JSON.stringify({ found: { crucian: 2, koi: 1 } }),
  "chiikawa-town:まだ知らない遊び": JSON.stringify({ level: 3 }),
};
const CURRENT = { "chiikawa-town": JSON.stringify({ money: 5 }), "chiikawa-town:bonds": JSON.stringify({ points: {} }), other: "よその記録" };
const fileWith = (changes) => JSON.stringify({ ...JSON.parse(packSave(RECORDS)), ...changes });

test("機器の速さで決まる画質の記録は、ほかの機器へ持っていくファイルに入れない", () => {
  const storage = memory({ "chiikawa-town-sound": "on" });
  openDrawer(storage, "quality").write({ level: 3, at: 0 });
  assert.deepEqual(Object.keys(readRecords(storage)), ["chiikawa-town-sound"]);
});

test("ゲームが残す記録と、まだ知らない chiikawa-town: の記録を、すべて書き出す", () => {
  const storage = memory({ "chiikawa-town-sound": "on", "chiikawa-town:まだ知らない遊び": "[1]", other: "よその記録" });
  new Shop({ money: 0 }, 4, storage).save();
  new Album(storage).add("data:image/jpeg;base64,AAAA");
  openDrawer(storage, "rooms").write({});

  const { records } = openSave(packSave(readRecords(storage)));
  assert.deepEqual(Object.keys(records).sort(),
    ["chiikawa-town", "chiikawa-town-photos", "chiikawa-town-sound", "chiikawa-town:rooms", "chiikawa-town:まだ知らない遊び"]);
});

test("関係のない鍵は、読まないし書かない", () => {
  const storage = memory(CURRENT);
  const touched = [];
  for (const name of ["getItem", "setItem", "removeItem"]) {
    const original = storage[name];
    storage[name] = (key, ...rest) => {
      touched.push(key);
      return original.call(storage, key, ...rest);
    };
  }
  replaceRecords(storage, RECORDS);
  assert.ok(!touched.includes("other"));
  assert.equal(storage.map.get("other"), "よその記録");
});

test("書き出したファイルを読み込むと、記録が書き出したときと同じになる", () => {
  const storage = memory(CURRENT);
  const save = openSave(packSave(RECORDS, new Date("2026-12-23T01:00:00Z")));
  assert.equal(save.savedAt, "2026-12-23T01:00:00.000Z");
  assert.deepEqual(replaceRecords(storage, save.records), { replaced: true });
  assert.deepEqual(readRecords(storage), RECORDS);
});

test("置き換える前に、お金と図鑑と写真の数が分かる", () => {
  assert.deepEqual(summarize(RECORDS), { money: 1200, creatures: 2, photos: 1 });
  assert.deepEqual(summarize({}), { money: 0, creatures: 0, photos: 0 });
});

test("ゲームが読めない記録は、ほかを読み込めるように、書き出しに入れない", () => {
  const { records } = openSave(packSave({ ...RECORDS, "chiikawa-town:bonds": "{こわれた" }));
  assert.deepEqual(records, RECORDS);
});

for (const [name, text, refusal] of [
  ["JSONでないファイル", "これはセーブではない", REFUSALS.broken],
  ["途中で切れたファイル", packSave(RECORDS).slice(0, -20), REFUSALS.broken],
  ["別のファイル", JSON.stringify({ name: "package", version: 1 }), REFUSALS.other],
  ["配列のファイル", "[1,2]", REFUSALS.other],
  ["null だけのファイル", "null", REFUSALS.other],
  ["新しすぎる版のファイル", fileWith({ version: 2, records: "形が変わった" }), REFUSALS.newer],
  ["版の型が違うファイル", fileWith({ version: "1" }), REFUSALS.broken],
  ["日付のないファイル", fileWith({ savedAt: 0 }), REFUSALS.broken],
  ["記録が配列のファイル", fileWith({ records: [] }), REFUSALS.broken],
  ["記録が空のファイル", fileWith({ records: {} }), REFUSALS.broken],
  ["関係のない鍵が混じったファイル", fileWith({ records: { ...RECORDS, token: "\"x\"" } }), REFUSALS.broken],
  ["記録の値が文字でないファイル", fileWith({ records: { "chiikawa-town": { money: 1 } } }), REFUSALS.broken],
  ["記録の中身がこわれたファイル", fileWith({ records: { "chiikawa-town:rooms": "{" } }), REFUSALS.broken],
  ["お金の型が違うファイル", fileWith({ records: { "chiikawa-town": "{\"money\":\"999\"}" } }), REFUSALS.broken],
  ["写真の型が違うファイル", fileWith({ records: { "chiikawa-town-photos": "{\"photos\":1}" } }), REFUSALS.broken],
  ["大きすぎるファイル", " ".repeat(MAX_BYTES + 1), REFUSALS.large],
]) {
  test(`${name}は断り、読み込む記録を返さない`, () => {
    assert.deepEqual(openSave(text), { refusal });
  });
}

test("容量がぎりぎりでも、古い記録より大きくない記録には置き換えられる", () => {
  const size = Object.entries(RECORDS).reduce((sum, [k, v]) => sum + k.length + v.length, 0);
  const storage = memory(RECORDS, size);
  assert.equal(replaceRecords(storage, RECORDS).replaced, true);
});

test("途中で容量が足りなくなると、読み込む前の記録に戻る", () => {
  const storage = memory(CURRENT, 200);
  assert.deepEqual(replaceRecords(storage, RECORDS), { replaced: false });
  assert.deepEqual(Object.fromEntries(storage.map), CURRENT);
});

test("元に戻すこともできないときは、読み込む前の記録を返す", () => {
  const storage = memory(CURRENT);
  storage.setItem = () => {
    throw new Error("書けない");
  };
  const { other, ...before } = CURRENT;
  assert.deepEqual(replaceRecords(storage, RECORDS), { replaced: false, before });
});

test("書き込みを止めたあとは、古い状態を書き戻しても、記録が変わらない", () => {
  class Store {
    map = new Map([["chiikawa-town", "読み込んだ記録"]]);
    setItem(key, value) { this.map.set(key, value); }
    removeItem(key) { this.map.delete(key); }
    clear() { this.map.clear(); }
  }
  const storage = new Store();
  sealWrites(Store.prototype);
  storage.setItem("chiikawa-town", "古い状態");
  storage.removeItem("chiikawa-town");
  storage.clear();
  assert.deepEqual([...storage.map], [["chiikawa-town", "読み込んだ記録"]]);
});
