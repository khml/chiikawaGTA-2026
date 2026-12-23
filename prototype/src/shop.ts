// 描画に依存しない、お店の品ぞろえと買い物の決まり。

import type { RoomLook } from "./decor.ts";
import { arrange, FURNITURE, plainRoom, restoreRoom } from "./decor.ts";
import { DISHES, Effect, MEAL_SECONDS } from "./meal.ts";
import { restoreRecord } from "./notice-board.ts";

export const SNACK_SECONDS = 60;
export const KIT_MAX = 3;

/** お店の品。price のない物は、依頼のお礼でもらう。 */
export interface Item {
  id: string; kind: string; name: string; price?: number; note?: string;
  /** その店だけの品。無ければ、おみせにも並ぶ。 */
  only?: "bakery" | "toyShop";
  /** 食べ物の効き目と長さ。無ければプリンと同じ。 */
  effect?: "speed" | "reach" | "jump"; seconds?: number;
}
/** お金と、依頼の記録を持つもの。 */
export interface Wallet { money: number; done?: unknown; rank?: unknown }
type Slots = (string | null)[];

export const ITEMS: Item[] = [
  { id: "pudding", kind: "snack", name: "プリン", price: 50, note: "60秒間、足が速くなる" },
  { id: "nejiri", kind: "snack", name: "ねじりパン", price: 40, note: "45秒間、足が速くなる", only: "bakery", effect: "speed", seconds: 45 },
  { id: "kurumi", kind: "snack", name: "くるみパン", price: 60, note: "90秒間、拾える範囲が広がる", only: "bakery", effect: "reach", seconds: 90 },
  { id: "fukuran", kind: "snack", name: "ふくらみパン", price: 60, note: "90秒間、高く跳べる", only: "bakery", effect: "jump", seconds: 90 },
  { id: "ribbon", kind: "hat", name: "赤いリボン", price: 150, note: "1つ買えばみんなで使える" },
  { id: "straw", kind: "hat", name: "麦わら帽子", price: 300, note: "1つ買えばみんなで使える" },
  { id: "crown", kind: "hat", name: "王冠", price: 1200, note: "1つ買えばみんなで使える" },
  { id: "apron", kind: "clothes", name: "エプロン", price: 200, note: "1つ買えばみんなで使える" },
  { id: "happi", kind: "clothes", name: "はっぴ", price: 400, note: "1つ買えばみんなで使える" },
  { id: "cape", kind: "clothes", name: "マント", price: 600, note: "1つ買えばみんなで使える" },
  { id: "pajama", kind: "clothes", name: "パジャマ", price: 800, note: "着ぐるみ。着ている間は帽子を隠す" },
  { id: "dino", kind: "clothes", name: "恐竜の着ぐるみ", price: 1200, note: "着ている間は帽子を隠す" },
  { id: "star", kind: "clothes", name: "星の着ぐるみ", price: 1500, note: "着ている間は帽子を隠す" },
  { id: "turbo", kind: "car", name: "ターボエンジン", price: 500, note: "車の最高速度が上がる" },
  { id: "gold", kind: "car", name: "金色の塗装", price: 800, note: "乗れる車3台が金色になる" },
  { id: "kit", kind: "kit", name: "修理キット", price: 80, note: "傷んだ車を直す。3つまで" },
  { id: "propeller", kind: "tool", name: "プロペラ", price: 400, note: "跳んで押し直すと、空を飛ぶ" },
  { id: "rod", kind: "tool", name: "釣り竿", price: 200, note: "池や海の岸で、釣りができる" },
  { id: "net", kind: "tool", name: "虫とり網", price: 150, note: "草木のそばの虫を、つかまえる" },
  ...FURNITURE,
];

/** お店に並べる品。 */
export const GOODS = ITEMS.filter(({ price }) => price);

/** 買える店。並ぶ品が違うだけで、買う計算は Shop.choose の1つだけ。 */
export interface Store {
  id: string; name: string; sells(item: Item): boolean;
  /** 棚の名前が店の品に合わないときの言い替えと、開いたときに見せる棚。 */
  labels?: Record<string, string>; first?: string;
}

const TOY_SHOP_TOO = ["plush", "propeller", "rod", "net"];
const store = (id: string, name: string, sells: Store["sells"], look: Pick<Store, "labels" | "first"> = {}): Store => ({ id, name, sells, ...look });
/** id は、general のほかは rooms.ts の部屋の id と同じ。 */
export const STORES: Record<string, Store> = Object.fromEntries([
  store("general", "おみせ", ({ only }) => !only),
  store("clothesShop", "ふくや", ({ kind }) => kind === "hat" || kind === "clothes"),
  store("furnitureShop", "かぐや", (item) => isDecor(item) && !item.only && item.id !== "plush"),
  store("bakery", "パンや", ({ kind }) => kind === "snack"),
  store("toyShop", "おもちゃや", ({ id, only }) => only === "toyShop" || TOY_SHOP_TOO.includes(id),
    { labels: { "着る物": "遊ぶ道具", "家具": "おもちゃ" }, first: "家具" }),
].map((s) => [s.id, s]));

/** お店の棚。どの品も、ちょうど1つの棚に並ぶ。 */
export const SHELVES = [
  { name: "着る物", kinds: ["hat", "clothes", "tool"] },
  { name: "食べ物", kinds: ["snack"] },
  { name: "車", kinds: ["car", "kit"] },
  { name: "家具", kinds: ["furniture", "theme"] },
];

/** 体に着ける物。キャラごとに、種類ごとに1つ。 */
const SLOTS: Record<string, "hats" | "clothes"> = { hat: "hats", clothes: "clothes" };
export const isWorn = ({ kind }: Pick<Item, "kind">) => kind in SLOTS;

/** 部屋に飾る物。お店では買うだけで、使い方は部屋で選ぶ。 */
export const isDecor = ({ kind }: Pick<Item, "kind">) => kind === "furniture" || kind === "theme";

/** 買うだけで、お店で使う・外すを選ばない物。 */
export const isBuyOnce = (item: Pick<Item, "kind">) => item.kind === "tool" || isDecor(item);

const itemOf = (id: string) => ITEMS.find((item) => item.id === id);
const SAVE_KEY = "chiikawa-town";

export class Shop {
  wallet: Wallet;
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  owned = new Set<string>();
  enabled = new Set<string>();
  hats: Slots;
  clothes: Slots;
  /** 食べた物の効き目。プリンと食事で1つを分け合う。 */
  effect = new Effect();
  kits = 0;
  room: RoomLook = plainRoom();

  /** wallet は money を持つもの。storage は使えない環境では null。 */
  constructor(wallet: Wallet, castSize: number, storage: Shop["storage"] = null) {
    this.wallet = wallet;
    this.storage = storage;
    this.hats = Array(castSize).fill(null);
    this.clothes = Array(castSize).fill(null);
    this.load();
  }

  /** character は、キャラごとに着ける物だけで使う。 */
  isOn(id: string, character?: number) {
    const slot = SLOTS[itemOf(id).kind];
    return slot ? this[slot][character] === id : this.enabled.has(id);
  }

  /** 見せる姿。trying は試着している品で、持ち物や保存の記録には入れない。 */
  outfit(character: number, trying: string | null = null) {
    const now = { hat: this.hats[character], clothes: this.clothes[character] };
    if (!trying) return now;
    const { kind } = itemOf(trying);
    // 着ぐるみのまま帽子を試すと、隠れて見えない
    return kind === "hat" ? { hat: trying, clothes: null } : { ...now, [kind]: trying };
  }

  /** ボタン1つで、買う・使う・外すを切り替える。変化がなければ null。 */
  choose(id: string, character: number) {
    const item = itemOf(id);
    if (!item.price) return null;
    if (item.kind === "kit" && this.kits >= KIT_MAX) return null;
    if (isBuyOnce(item) && this.owned.has(id)) return null;
    const buying = item.kind === "snack" || !this.owned.has(id);
    if (buying) {
      if (this.wallet.money < item.price) return null;
      this.wallet.money -= item.price;
    }
    if (item.kind === "snack") this.effect.take(item.effect ?? "speed", item.seconds ?? SNACK_SECONDS);
    else if (item.kind === "kit") this.kits++;
    else if (isBuyOnce(item)) this.owned.add(id);
    else {
      this.owned.add(id);
      const on = !this.isOn(id, character);
      if (isWorn(item)) this[SLOTS[item.kind]][character] = on ? id : null;
      else if (on) this.enabled.add(id);
      else this.enabled.delete(id);
    }
    this.save();
    return buying ? "bought" : "switched";
  }

  /** 依頼のお礼の家具を受け取る。保存は、お金と合わせて呼ぶ側が行う。 */
  receive(id: string) {
    this.owned.add(id);
  }

  /** 部屋の場所に家具を置く。itemId が null なら外す。 */
  decorate(spotId: string, itemId: string | null) {
    this.room = arrange(this.room, spotId, itemId);
    this.save();
  }

  /** 部屋の色を選ぶ。null なら元の色。 */
  paint(theme: string | null) {
    this.room = { ...this.room, theme };
    this.save();
  }

  /** 持っていれば1つ減らして true。 */
  useKit() {
    if (!this.kits) return false;
    this.kits--;
    this.save();
    return true;
  }

  /** 効き目の残り秒数。書き込むと、プリンと同じ足が速い効き目になる。 */
  get snackLeft() {
    return this.effect.left;
  }

  set snackLeft(seconds: number) {
    this.effect.take("speed", seconds);
  }

  /** 食事の代金を払って効き目を得る。仲間がいても1人分。お金が足りなければ false。 */
  dine(dish: keyof typeof DISHES) {
    const { price, effect } = DISHES[dish];
    if (this.wallet.money < price) return false;
    this.wallet.money -= price;
    this.effect.take(effect, MEAL_SECONDS);
    this.save();
    return true;
  }

  update(dt: number) {
    this.effect.update(dt);
  }

  save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify({
        money: this.wallet.money, owned: [...this.owned], enabled: [...this.enabled], hats: this.hats, clothes: this.clothes, kits: this.kits, room: this.room,
        done: this.wallet.done, rank: this.wallet.rank,
      }));
    } catch {
      // 容量切れなどで残せなくても、遊び続けられる方を優先する
      this.storage = null;
    }
  }

  load() {
    let saved: any;
    try {
      saved = JSON.parse(this.storage?.getItem(SAVE_KEY) ?? "null");
    } catch {
      return;
    }
    if (!saved) return;
    // 品ぞろえを変えたあとの古い記録でも起動できるよう、今ある品だけを戻す
    const known = (ids: unknown): string[] => (Array.isArray(ids) ? ids.filter((id) => itemOf(id)) : []);
    if (Number.isSafeInteger(saved.money) && saved.money >= 0) this.wallet.money = saved.money;
    Object.assign(this.wallet, restoreRecord(saved));
    // 使うと減る品は持ち物に数えない。壊れた記録で持っていることになると、代金を払わずに増える
    this.owned = new Set(known(saved.owned).filter((id) => !["snack", "kit"].includes(itemOf(id).kind)));
    this.enabled = new Set(known(saved.enabled).filter((id) => this.owned.has(id)));
    this.kits = Number.isInteger(saved.kits) ? Math.max(0, Math.min(KIT_MAX, saved.kits)) : 0;
    this.room = restoreRoom(saved.room, this.owned);
    for (const [kind, slot] of Object.entries(SLOTS)) {
      this[slot] = this[slot].map((_, i) => (this.owned.has(saved[slot]?.[i]) && itemOf(saved[slot][i]).kind === kind ? saved[slot][i] : null));
    }
  }
}

let substitute: Storage | null = null;

/** これより後に openStorage で開く先を替える。速さを測るときに、本物の記録へ触れないため。 */
export function useStorage(storage: Storage) {
  substitute = storage;
}

/** Portalの隔離された画面などでは、localStorageに触れるだけで例外になる。 */
export function openStorage() {
  if (substitute) return substitute;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
