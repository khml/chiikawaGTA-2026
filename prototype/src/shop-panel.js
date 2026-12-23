import { isBuyOnce, GOODS, isWorn, KIT_MAX, SHELVES } from "./shop.js";

const byId = (id) => document.getElementById(id);

export class ShopPanel {
  constructor(shop, { onChange, onClose }) {
    this.shop = shop;
    this.onChange = onChange;
    /** 試着している品の id。買う前に姿を見るためだけのもの。 */
    this.trying = null;
    this.tabs = SHELVES.map(({ name }, i) => {
      const tab = document.createElement("button");
      tab.textContent = name;
      tab.addEventListener("click", () => {
        this.shelf = i;
        this.try(null);
        byId("shop").scrollTop = 0;
      });
      byId("shop-shelves").append(tab);
      return tab;
    });
    this.shelf = 0;
    this.tries = new Map();
    this.rows = [];
    this.buttons = GOODS.map((item) => {
      const row = document.createElement("li");
      const label = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = item.name;
      const note = document.createElement("small");
      note.textContent = item.note;
      if (item.kind === "kit") this.kitNote = note;
      label.append(name, note);
      const button = document.createElement("button");
      button.addEventListener("click", () => {
        const changed = shop.choose(item.id, this.character);
        if (changed) this.trying = null;
        if (changed) onChange();
        this.render();
      });
      row.append(label);
      if (isWorn(item)) {
        const look = document.createElement("button");
        look.className = "try";
        look.addEventListener("click", () => this.try(this.trying === item.id ? null : item.id));
        this.tries.set(item.id, look);
        row.append(button, look);
      } else row.append(button);
      this.rows.push(row);
      byId("shop-items").append(row);
      return button;
    });
    byId("shop-close").addEventListener("click", onClose);
    byId("shop-unsaved").hidden = Boolean(shop.storage);
  }

  get open() {
    return !byId("shop").hidden;
  }

  get box() {
    return byId("shop").getBoundingClientRect();
  }

  try(id) {
    this.trying = id;
    this.onChange();
    this.render();
  }

  show(character, name) {
    this.trying = null;
    this.character = character;
    byId("shop-character").textContent = name;
    byId("shop").hidden = false;
    document.body.classList.add("shopping");
    this.try(null);
  }

  hide() {
    byId("shop").hidden = true;
    document.body.classList.remove("shopping");
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
    if (this.trying) this.try(null);
  }

  render() {
    const { shop, character } = this;
    byId("shop-money").textContent = `${shop.wallet.money}円`;
    this.tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === this.shelf)));
    GOODS.forEach((item, i) => {
      this.rows[i].hidden = !SHELVES[this.shelf].kinds.includes(item.kind);
      const button = this.buttons[i];
      const owned = shop.owned.has(item.id);
      const on = owned && shop.isOn(item.id, character);
      const full = item.kind === "kit" && shop.kits >= KIT_MAX;
      if (item.kind === "kit") this.kitNote.textContent = `${item.note}（持っている数 ${shop.kits}）`;
      const bought = owned && isBuyOnce(item);
      const action = full ? "いっぱい" : bought ? "購入ずみ" : !owned ? `${item.price}円で買う`
        : item.kind === "hat" ? (on ? "はずす" : "かぶる") : item.kind === "clothes" ? (on ? "脱ぐ" : "着る") : (on ? "元に戻す" : "使う");
      button.textContent = action;
      button.setAttribute("aria-label", `${item.name}：${action}`);
      button.disabled = full || bought || (!owned && shop.wallet.money < item.price);
      button.classList.toggle("on", on);
      const look = this.tries.get(item.id);
      if (!look) return;
      const trying = this.trying === item.id;
      look.hidden = owned;
      look.textContent = trying ? "やめる" : "試着";
      look.setAttribute("aria-label", `試着：${item.name}`);
      look.setAttribute("aria-pressed", trying);
    });
  }
}
