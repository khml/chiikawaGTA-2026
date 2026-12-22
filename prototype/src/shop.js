// 描画に依存しない、お店の品ぞろえと買い物の決まり。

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
];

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
    this.load();
  }

  isOn(id, character) {
    return itemOf(id).kind === "hat" ? this.hats[character] === id : this.enabled.has(id);
  }

  /** ボタン1つで、買う・使う・外すを切り替える。変化がなければ null。 */
  choose(id, character) {
    const item = itemOf(id);
    if (item.kind === "kit" && this.kits >= KIT_MAX) return null;
    const buying = item.kind === "snack" || !this.owned.has(id);
    if (buying) {
      if (this.wallet.money < item.price) return null;
      this.wallet.money -= item.price;
    }
    if (item.kind === "snack") this.snackLeft = SNACK_SECONDS;
    else if (item.kind === "kit") this.kits++;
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
        money: this.wallet.money, owned: [...this.owned], enabled: [...this.enabled], hats: this.hats, kits: this.kits,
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
    this.owned = new Set(known(saved.owned).filter((id) => ["hat", "car"].includes(itemOf(id).kind)));
    this.enabled = new Set(known(saved.enabled).filter((id) => this.owned.has(id)));
    this.kits = Number.isInteger(saved.kits) ? Math.max(0, Math.min(KIT_MAX, saved.kits)) : 0;
    this.hats = this.hats.map((_, i) => (this.owned.has(saved.hats?.[i]) ? saved.hats[i] : null));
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
