// 描画に依存しない、お店の品ぞろえと買い物の決まり。

import { arrange, FURNITURE, plainRoom, restoreRoom } from "./decor.js";

export const SNACK_SECONDS = 60;
export const SNACK_SPEED = 1.5;
export const KIT_MAX = 3;

export const ITEMS = [
  { id: "pudding", kind: "snack", name: "プリン", price: 50, note: "60秒間、足が速くなる" },
  { id: "ribbon", kind: "hat", name: "赤いリボン", price: 150, note: "1つ買えばみんなで使える" },
  { id: "straw", kind: "hat", name: "麦わら帽子", price: 300, note: "1つ買えばみんなで使える" },
  { id: "crown", kind: "hat", name: "王冠", price: 1200, note: "1つ買えばみんなで使える" },
  { id: "turbo", kind: "car", name: "ターボエンジン", price: 500, note: "車の最高速度が上がる" },
  { id: "gold", kind: "car", name: "金色の塗装", price: 800, note: "乗れる車3台が金色になる" },
  { id: "kit", kind: "kit", name: "修理キット", price: 80, note: "傷んだ車を直す。3つまで" },
  { id: "propeller", kind: "tool", name: "プロペラ", price: 400, note: "跳んで押し直すと、空を飛ぶ" },
  ...FURNITURE,
];

/** お店に並べる品。 */
export const GOODS = ITEMS.filter(({ price }) => price);

/** 部屋に飾る物。お店では買うだけで、使い方は部屋で選ぶ。 */
export const isDecor = ({ kind }) => kind === "furniture" || kind === "theme";

/** 買うだけで、お店で使う・外すを選ばない物。 */
export const isBuyOnce = (item) => item.kind === "tool" || isDecor(item);

const itemOf = (id) => ITEMS.find((item) => item.id === id);
const SAVE_KEY = "chiikawa-town";

export class Shop {
  /** wallet は money を持つもの。storage は使えない環境では null。 */
  constructor(wallet, castSize, storage = null) {
    this.wallet = wallet;
    this.storage = storage;
    this.owned = new Set();
    this.enabled = new Set();
    this.hats = Array(castSize).fill(null);
    this.snackLeft = 0;
    this.kits = 0;
    this.room = plainRoom();
    this.load();
  }

  isOn(id, character) {
    return itemOf(id).kind === "hat" ? this.hats[character] === id : this.enabled.has(id);
  }

  /** ボタン1つで、買う・使う・外すを切り替える。変化がなければ null。 */
  choose(id, character) {
    const item = itemOf(id);
    if (!item.price) return null;
    if (item.kind === "kit" && this.kits >= KIT_MAX) return null;
    if (isBuyOnce(item) && this.owned.has(id)) return null;
    const buying = item.kind === "snack" || !this.owned.has(id);
    if (buying) {
      if (this.wallet.money < item.price) return null;
      this.wallet.money -= item.price;
    }
    if (item.kind === "snack") this.snackLeft = SNACK_SECONDS;
    else if (item.kind === "kit") this.kits++;
    else if (isBuyOnce(item)) this.owned.add(id);
    else {
      this.owned.add(id);
      const on = !this.isOn(id, character);
      if (item.kind === "hat") this.hats[character] = on ? id : null;
      else if (on) this.enabled.add(id);
      else this.enabled.delete(id);
    }
    this.save();
    return buying ? "bought" : "switched";
  }

  /** 依頼のお礼の家具を受け取る。保存は、お金と合わせて呼ぶ側が行う。 */
  receive(id) {
    this.owned.add(id);
  }

  /** 部屋の場所に家具を置く。itemId が null なら外す。 */
  decorate(spotId, itemId) {
    this.room = arrange(this.room, spotId, itemId);
    this.save();
  }

  /** 部屋の色を選ぶ。null なら元の色。 */
  paint(theme) {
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

  update(dt) {
    this.snackLeft = Math.max(0, this.snackLeft - dt);
  }

  save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify({
        money: this.wallet.money, owned: [...this.owned], enabled: [...this.enabled], hats: this.hats, kits: this.kits, room: this.room,
      }));
    } catch {
      // 容量切れなどで残せなくても、遊び続けられる方を優先する
      this.storage = null;
    }
  }

  load() {
    let saved;
    try {
      saved = JSON.parse(this.storage?.getItem(SAVE_KEY) ?? "null");
    } catch {
      return;
    }
    if (!saved) return;
    // 品ぞろえを変えたあとの古い記録でも起動できるよう、今ある品だけを戻す
    const known = (ids) => (Array.isArray(ids) ? ids.filter((id) => itemOf(id)) : []);
    if (Number.isSafeInteger(saved.money) && saved.money >= 0) this.wallet.money = saved.money;
    // 使うと減る品は持ち物に数えない。壊れた記録で持っていることになると、代金を払わずに増える
    this.owned = new Set(known(saved.owned).filter((id) => !["snack", "kit"].includes(itemOf(id).kind)));
    this.enabled = new Set(known(saved.enabled).filter((id) => this.owned.has(id)));
    this.kits = Number.isInteger(saved.kits) ? Math.max(0, Math.min(KIT_MAX, saved.kits)) : 0;
    this.room = restoreRoom(saved.room, this.owned);
    this.hats = this.hats.map((_, i) => (this.owned.has(saved.hats?.[i]) && itemOf(saved.hats[i]).kind === "hat" ? saved.hats[i] : null));
  }
}

/** Portalの隔離された画面などでは、localStorageに触れるだけで例外になる。 */
export function openStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
