import { isBuyOnce, GOODS, KIT_MAX } from "./shop.js";

const byId = (id) => document.getElementById(id);

export class ShopPanel {
  constructor(shop, { onChange, onClose }) {
    this.shop = shop;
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
        if (shop.choose(item.id, this.character)) onChange();
        this.render();
      });
      row.append(label, button);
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

  show(character, name) {
    this.character = character;
    byId("shop-character").textContent = name;
    byId("shop").hidden = false;
    document.body.classList.add("shopping");
    this.render();
  }

  hide() {
    byId("shop").hidden = true;
    document.body.classList.remove("shopping");
    document.activeElement?.blur();
  }

  render() {
    const { shop, character } = this;
    byId("shop-money").textContent = `${shop.wallet.money}円`;
    GOODS.forEach((item, i) => {
      const button = this.buttons[i];
      const owned = shop.owned.has(item.id);
      const on = owned && shop.isOn(item.id, character);
      const full = item.kind === "kit" && shop.kits >= KIT_MAX;
      if (item.kind === "kit") this.kitNote.textContent = `${item.note}（持っている数 ${shop.kits}）`;
      const bought = owned && isBuyOnce(item);
      const action = full ? "いっぱい" : bought ? "購入ずみ" : !owned ? `${item.price}円で買う`
        : item.kind === "hat" ? (on ? "はずす" : "かぶる") : (on ? "元に戻す" : "使う");
      button.textContent = action;
      button.setAttribute("aria-label", `${item.name}：${action}`);
      button.disabled = full || bought || (!owned && shop.wallet.money < item.price);
      button.classList.toggle("on", on);
    });
  }
}
