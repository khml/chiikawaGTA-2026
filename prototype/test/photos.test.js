import assert from "node:assert/strict";
import { test } from "node:test";
import { Album, PHOTO_KEY, PHOTO_MAX, RESERVE, WALL_SPOTS } from "../src/photos.js";
import { Shop } from "../src/shop.js";

const [LEFT, RIGHT] = WALL_SPOTS;
const picture = (name, size = 20_000) => `data:image/jpeg;base64,${name}${"A".repeat(size)}`;

/** quota 字までしか入らない localStorage の代わり。 */
function box(quota = Infinity) {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem(key, value) {
      const used = [...map].reduce((sum, [k, v]) => sum + (k === key ? 0 : k.length + v.length), 0);
      if (used + key.length + value.length > quota) throw new DOMException("いっぱいです", "QuotaExceededError");
      map.set(key, value);
    },
    removeItem: (key) => map.delete(key),
    keys: () => [...map.keys()],
  };
}

const filled = (storage) => {
  const album = new Album(storage);
  for (let i = 0; i < PHOTO_MAX; i++) album.add(picture(i, 10));
  return album;
};
const contents = (album) => album.list.map(({ data }) => data);

test("12枚まで残り、いっぱいのときは消す1枚を指定しないと増えも減りもしない", () => {
  const album = filled(box());
  const before = contents(album);
  assert.equal(album.add(picture("new")), null);
  assert.deepEqual(contents(album), before);
});

test("12枚のときは、選んだ1枚だけが同じ位置で入れ替わる", () => {
  const storage = box();
  const album = filled(storage);
  const expected = contents(album);
  expected[4] = picture("new");
  album.add(picture("new"), album.list[4].id);
  assert.deepEqual(contents(album), expected);
  assert.deepEqual(contents(new Album(storage)), expected);
});

test("写真で保存の場所がいっぱいになっても、お金、持ち物、家具は保存される", () => {
  const storage = box(150_000);
  const album = new Album(storage);
  for (let i = 0; i < PHOTO_MAX; i++) album.add(picture(i));
  assert.equal(album.kept, false);
  assert.equal(album.list.length, PHOTO_MAX);

  const wallet = { money: 5000 };
  const shop = new Shop(wallet, 4, storage);
  for (const id of ["ribbon", "bookshelf", "vase", "cave", "dino", "star"]) shop.choose(id, 0);
  shop.decorate("back-left", "bookshelf");
  shop.paint("cave");

  const reopened = { money: 0 };
  const again = new Shop(reopened, 4, storage);
  assert.equal(reopened.money, wallet.money);
  assert.ok(again.owned.has("vase"));
  assert.deepEqual(again.room, shop.room);
});

test("写真を増やすときは、ほかの記録が使える空きを残せる分だけ保存する", () => {
  const storage = box(RESERVE + 30_000);
  const album = new Album(storage);
  album.add(picture("a"));
  assert.equal(album.kept, true);
  album.add(picture("b"));
  assert.equal(album.kept, false);
  assert.deepEqual(storage.keys(), [PHOTO_KEY]);
  assert.equal(new Album(storage).list.length, 1);
});

test("保存できなかった写真は、写真を消して空きができれば保存される", () => {
  const storage = box(RESERVE + 30_000);
  const album = new Album(storage);
  const first = album.add(picture("a"));
  album.add(picture("b"));
  album.remove(first.id);
  assert.equal(album.kept, true);
  assert.deepEqual(contents(new Album(storage)), [picture("b")]);
});

test("保存を使えなくても、開いている間は撮った写真を見返せて、消える状態だと分かる", () => {
  for (const storage of [null, box(0)]) {
    const album = new Album(storage);
    const photo = album.add(picture("a"));
    assert.equal(album.find(photo.id).data, picture("a"));
    assert.equal(album.kept, false);
  }
});

test("飾った写真は開き直しても残り、同じ写真は1か所だけに飾られる", () => {
  const storage = box();
  const album = new Album(storage);
  const photo = album.add(picture("a"));
  album.hang(LEFT, photo.id);
  album.hang(RIGHT, photo.id);
  assert.deepEqual(new Album(storage).onWalls(), { [RIGHT]: picture("a") });
});

test("飾っている写真をアルバムから消すか入れ替えると、壁からも外れる", () => {
  const storage = box();
  const album = filled(storage);
  album.hang(LEFT, album.list[0].id);
  album.hang(RIGHT, album.list[1].id);
  album.remove(album.list[0].id);
  album.add(picture("x"));
  album.add(picture("new"), album.list[0].id);
  assert.deepEqual(album.walls, {});
  assert.deepEqual(new Album(storage).walls, {});
});

test("壊れた記録は、写真として使える物と、ある写真を指す壁だけを戻す", () => {
  const storage = box();
  const good = { id: 1, data: picture("a", 1) };
  storage.setItem(PHOTO_KEY, JSON.stringify({ photos: [good, { id: 1, data: good.data }, { id: 2, data: "https://example.com/x.jpg" }, null], walls: { [LEFT]: 2, [RIGHT]: 1, floor: 1 } }));
  const album = new Album(storage);
  assert.deepEqual(album.list, [good]);
  assert.deepEqual(album.walls, { [RIGHT]: 1 });
  storage.setItem(PHOTO_KEY, "{");
  assert.deepEqual(new Album(storage).list, []);
});
