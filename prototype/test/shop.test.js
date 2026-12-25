import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorld } from "../src/world.ts";
import { meadow as area } from "../src/areas/meadow/index.js";
import { HALF_SIZE } from "../src/layout.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { GOODS, isDecor, ITEMS, SHELVES, Shop, SNACK_SECONDS } from "../src/shop.ts";
import { driveCar, MAX_SPEED, TURBO_SPEED } from "../src/vehicle.ts";

const { areas: [meadow] } = createWorld([area]);
const { missions: MISSIONS, obstacles, shop: SHOP } = meadow;

const priceOf = (id) => ITEMS.find((item) => item.id === id).price;

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
}

test("お金が足りないと買えず、何も減らない", () => {
  const wallet = { money: priceOf("ribbon") - 1 };
  const shop = new Shop(wallet, 3);
  assert.equal(shop.choose("ribbon", 0), null);
  assert.equal(wallet.money, priceOf("ribbon") - 1);
  assert.deepEqual(shop.hats, [null, null, null]);
});

test("帽子は買うとその場でかぶり、2体目からは無料で使える", () => {
  const wallet = { money: 1000 };
  const shop = new Shop(wallet, 3);
  assert.equal(shop.choose("ribbon", 0), "bought");
  assert.equal(shop.choose("ribbon", 2), "switched");
  assert.equal(wallet.money, 1000 - priceOf("ribbon"));
  assert.deepEqual(shop.hats, ["ribbon", null, "ribbon"]);
});

test("帽子は1体に1つで、外すこともできる", () => {
  const shop = new Shop({ money: 5000 }, 3);
  shop.choose("ribbon", 0);
  shop.choose("crown", 0);
  assert.equal(shop.hats[0], "crown");
  shop.choose("crown", 0);
  assert.equal(shop.hats[0], null);
});

test("車の強化は、買ったあと無料で切り替えられる", () => {
  const wallet = { money: priceOf("turbo") };
  const shop = new Shop(wallet, 3);
  shop.choose("turbo", 0);
  assert.ok(shop.isOn("turbo"));
  shop.choose("turbo", 0);
  assert.ok(!shop.isOn("turbo"));
  assert.equal(wallet.money, 0);
});

test("プリンは毎回お金がかかり、時間がたつと効果が切れる", () => {
  const wallet = { money: priceOf("pudding") * 2 };
  const shop = new Shop(wallet, 3);
  shop.choose("pudding", 0);
  shop.update(SNACK_SECONDS - 1);
  assert.ok(shop.snackLeft > 0);
  shop.update(2);
  assert.equal(shop.snackLeft, 0);
  assert.equal(shop.choose("pudding", 0), "bought");
  assert.equal(wallet.money, 0);
});

test("お金と買った物は、開き直しても残る", () => {
  const storage = memoryStorage();
  const first = new Shop({ money: 1000 }, 3, storage);
  first.choose("ribbon", 1);
  first.choose("turbo", 0);
  const wallet = { money: 0 };
  const second = new Shop(wallet, 3, storage);
  assert.equal(wallet.money, 1000 - priceOf("ribbon") - priceOf("turbo"));
  assert.deepEqual(second.hats, [null, "ribbon", null]);
  assert.ok(second.isOn("turbo"));
});

for (const [name, saved] of [
  ["壊れた記録", "{oops"],
  ["今はない品と不正な金額の記録", '{"money":-5,"owned":["old"],"enabled":["gold"],"hats":["crown","old"]}'],
]) {
  test(`${name}があっても、初めの状態で遊べる`, () => {
    const wallet = { money: 0 };
    const shop = new Shop(wallet, 3, memoryStorage({ "chiikawa-town": saved }));
    assert.equal(wallet.money, 0);
    assert.equal(shop.owned.size + shop.enabled.size, 0);
    assert.deepEqual(shop.hats, [null, null, null]);
  });
}

test("保存できない環境でも買い物はできる", () => {
  const full = { getItem: () => null, setItem: () => { throw new Error("full"); } };
  const shop = new Shop({ money: 1000 }, 3, full);
  assert.equal(shop.choose("ribbon", 0), "bought");
});

test("依頼を一巡すれば、何か1つは残る物を買える", () => {
  const income = MISSIONS.reduce((sum, { reward }) => sum + reward, 0);
  assert.ok(ITEMS.some(({ kind, price }) => kind !== "snack" && price <= income));
});

test("ターボを付けると、通常より速く走れる", () => {
  const topSpeed = (limit) => {
    let car = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
    for (let i = 0; i < 300; i++) car = driveCar(car, { forward: true }, 1 / 60, limit);
    return car.speed;
  };
  assert.equal(topSpeed(), MAX_SPEED);
  assert.equal(topSpeed(TURBO_SPEED), TURBO_SPEED);
});

test("お店の前には、障害物に邪魔されず立てる", () => {
  const p = resolvePosition(SHOP, obstacles, HALF_SIZE, BODY_RADIUS);
  assert.deepEqual({ x: p.x, z: p.z }, { x: SHOP.x, z: SHOP.z });
});

test("修理キットは3つまで持て、4つ目はお金が減らない", () => {
  const wallet = { money: 1000 };
  const shop = new Shop(wallet, 3);
  for (let i = 0; i < 3; i++) assert.equal(shop.choose("kit", 0), "bought");
  assert.equal(shop.choose("kit", 0), null);
  assert.equal(shop.kits, 3);
  assert.equal(wallet.money, 1000 - 3 * priceOf("kit"));
});

test("お金が足りないと、修理キットは買えない", () => {
  const wallet = { money: priceOf("kit") - 1 };
  const shop = new Shop(wallet, 3);
  assert.equal(shop.choose("kit", 0), null);
  assert.equal(shop.kits, 0);
});

test("修理キットは使うと減り、持っていなければ使えない", () => {
  const shop = new Shop({ money: 100 }, 3);
  assert.equal(shop.useKit(), false);
  shop.choose("kit", 0);
  assert.equal(shop.useKit(), true);
  assert.equal(shop.kits, 0);
});

test("持っている修理キットの数は、開き直しても残る", () => {
  const storage = memoryStorage();
  const first = new Shop({ money: 500 }, 3, storage);
  first.choose("kit", 0);
  first.choose("kit", 0);
  assert.equal(new Shop({ money: 0 }, 3, storage).kits, 2);
});

test("修理キットのない古い保存の記録を読んでも、お金と品物が残る", () => {
  const storage = memoryStorage({
    "chiikawa-town": JSON.stringify({ money: 640, owned: ["ribbon", "turbo"], enabled: ["turbo"], hats: ["ribbon", null, null] }),
  });
  const wallet = { money: 0 };
  const shop = new Shop(wallet, 3, storage);
  assert.equal(wallet.money, 640);
  assert.deepEqual([...shop.owned], ["ribbon", "turbo"]);
  assert.deepEqual(shop.hats, ["ribbon", null, null]);
  assert.equal(shop.kits, 0);
});

test("修理キットの数がおかしい記録は、0から3の整数にして読む", () => {
  for (const [saved, expected] of [[-1, 0], [99, 3], ["2", 0], [1.5, 0]]) {
    const storage = memoryStorage({ "chiikawa-town": JSON.stringify({ money: 100, owned: [], enabled: [], hats: [], kits: saved }) });
    assert.equal(new Shop({ money: 0 }, 3, storage).kits, expected, JSON.stringify(saved));
  }
});

test("持ち物に修理キットがある壊れた記録でも、代金を払わずには増えない", () => {
  const storage = memoryStorage({ "chiikawa-town": JSON.stringify({ money: 0, owned: ["kit"], enabled: [], hats: [] }) });
  const shop = new Shop({ money: 0 }, 3, storage);
  assert.equal(shop.choose("kit", 0), null);
  assert.equal(shop.kits, 0);
});

test("お金が足りないと、どの家具も買えず、お金が減らない", () => {
  for (const { id, price } of GOODS.filter(isDecor)) {
    const wallet = { money: price - 1 };
    const shop = new Shop(wallet, 3);
    assert.equal(shop.choose(id, 0), null, id);
    assert.equal(wallet.money, price - 1, id);
    assert.ok(!shop.owned.has(id), id);
  }
});

test("家具の代金は1回だけ減り、もう一度選んでも何も起きない", () => {
  for (const { id, price } of GOODS.filter(isDecor)) {
    const wallet = { money: 5000 };
    const shop = new Shop(wallet, 3);
    assert.equal(shop.choose(id, 0), "bought", id);
    assert.equal(shop.choose(id, 0), null, id);
    assert.equal(wallet.money, 5000 - price, id);
    assert.ok(shop.owned.has(id), id);
  }
});

test("お礼でもらう家具は、お店に並ばず、買えない。もらうと、開き直しても残る", () => {
  const storage = memoryStorage();
  const shop = new Shop({ money: 5000 }, 3, storage);
  assert.ok(!GOODS.some(({ id }) => id === "acorn"));
  assert.equal(shop.choose("acorn", 0), null);
  assert.ok(!shop.owned.has("acorn") && shop.wallet.money === 5000);
  shop.receive("acorn");
  shop.save();
  assert.ok(new Shop({ money: 0 }, 3, storage).owned.has("acorn"));
});

test("置いた家具と部屋の色は、開き直しても残る", () => {
  const storage = memoryStorage();
  const first = new Shop({ money: 5000 }, 3, storage);
  for (const id of ["vase", "rug", "matsuri"]) first.choose(id, 0);
  first.decorate("left", "vase");
  first.decorate("center", "rug");
  first.paint("matsuri");
  const again = new Shop({ money: 0 }, 3, storage);
  assert.deepEqual(again.room, { spots: { left: "vase", center: "rug" }, theme: "matsuri" });
  assert.ok(["vase", "rug", "matsuri"].every((id) => again.owned.has(id)));
});

test("家具のない古い保存の記録を読んでも、お金と品物が残り、何も置いていない部屋になる", () => {
  const storage = memoryStorage({
    "chiikawa-town": JSON.stringify({ money: 640, owned: ["ribbon", "turbo"], enabled: ["turbo"], hats: ["ribbon", null, null], kits: 2 }),
  });
  const wallet = { money: 0 };
  const shop = new Shop(wallet, 3, storage);
  assert.equal(wallet.money, 640);
  assert.deepEqual([...shop.owned], ["ribbon", "turbo"]);
  assert.deepEqual([...shop.enabled], ["turbo"]);
  assert.deepEqual(shop.hats, ["ribbon", null, null]);
  assert.equal(shop.kits, 2);
  assert.deepEqual(shop.room, { spots: {}, theme: null });
});

test("帽子の欄に家具がある壊れた記録では、何もかぶらない", () => {
  const storage = memoryStorage({ "chiikawa-town": JSON.stringify({ money: 0, owned: ["vase"], enabled: [], hats: ["vase", null, null] }) });
  assert.deepEqual(new Shop({ money: 0 }, 3, storage).hats, [null, null, null]);
});

test("試着の姿には品が入り、お金、持ち物、着ている物は変わらない", () => {
  const wallet = { money: 0 };
  const shop = new Shop(wallet, 2);
  assert.deepEqual(shop.outfit(0, "dino"), { hat: null, clothes: "dino" });
  assert.equal(shop.choose("dino", 0), null);
  assert.equal(wallet.money, 0);
  assert.equal(shop.owned.size, 0);
  assert.deepEqual(shop.outfit(0), { hat: null, clothes: null });
});

test("帽子と服は一緒に身に着けられ、着ぐるみを脱ぐと前の帽子のまま", () => {
  const shop = new Shop({ money: 5000 }, 2);
  shop.choose("ribbon", 0);
  shop.choose("dino", 0);
  assert.deepEqual(shop.outfit(0), { hat: "ribbon", clothes: "dino" });
  shop.choose("dino", 0);
  assert.deepEqual(shop.outfit(0), { hat: "ribbon", clothes: null });
});

test("服は1つ買えばみんなで着られ、だれが何を着るかは開き直しても残る", () => {
  const storage = memoryStorage();
  const wallet = { money: 5000 };
  const shop = new Shop(wallet, 4, storage);
  shop.choose("cape", 0);
  shop.choose("cape", 2);
  shop.choose("star", 3);
  assert.equal(wallet.money, 5000 - priceOf("cape") - priceOf("star"));
  assert.deepEqual(new Shop({ money: 0 }, 4, storage).clothes, ["cape", null, "cape", "star"]);
});

test("服のない古い記録を読んでも、お金と品物と帽子が残る", () => {
  const old = JSON.stringify({ money: 700, owned: ["ribbon", "gold"], enabled: ["gold"], hats: ["ribbon", null], kits: 2 });
  const wallet = { money: 0 };
  const shop = new Shop(wallet, 2, memoryStorage({ "chiikawa-town": old }));
  assert.equal(wallet.money, 700);
  assert.deepEqual([...shop.owned], ["ribbon", "gold"]);
  assert.deepEqual(shop.outfit(0), { hat: "ribbon", clothes: null });
  assert.equal(shop.kits, 2);
});

test("お店の品は、どれもちょうど1つの棚に並ぶ", () => {
  for (const { kind, name } of GOODS) assert.equal(SHELVES.filter(({ kinds }) => kinds.includes(kind)).length, 1, name);
});

test("プロペラは400円で1度だけ買え、開き直しても持っていて、払い直さない", () => {
  const storage = new Map();
  const store = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
  const wallet = { money: 1000 };
  const shop = new Shop(wallet, 4, store);
  assert.equal(shop.choose("propeller", 0), "bought");
  assert.equal(shop.choose("propeller", 1), null);
  assert.equal(wallet.money, 600);
  assert.ok(new Shop({ money: 0 }, 4, store).owned.has("propeller"));
});
