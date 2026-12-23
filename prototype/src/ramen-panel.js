// ラーメン屋の画面。出前かお手伝いかを選び、お手伝いでは注文を見て作る。お客さんの姿も出す。
import { BOIL_LIMIT, LIMIT, RamenShift, SOUPS, TOPPINGS } from "./areas/forest/ramen.js";
import { VillagerView } from "./villager-view.js";
import { VILLAGER_LOOKS } from "./villagers.js";

const byId = (id) => document.getElementById(id);
const ENTER_SECONDS = 0.6;
const ENTER_DISTANCE = 1.3;
// 注文の係が正面から見えるよう、カウンターより少しカメラの方へ向ける
const GUEST_HEADING = 0.5;

const bowl = (mark) => `<path d="M3 12h26c-1 9-6 14-13 14S4 21 3 12z" fill="#fff" stroke="#5b4636" stroke-width="2"/>${mark}`;
/** 色を見分けにくくても分かるよう、スープと具は形も変える。 */
const ICONS = {
  しょうゆ: bowl('<circle cx="16" cy="11" r="7" fill="#8a4b22" stroke="#5b4636" stroke-width="2"/>'),
  みそ: bowl('<path d="M16 3l9 15H7z" fill="#d9952f" stroke="#5b4636" stroke-width="2"/>'),
  しお: bowl('<path d="M16 3l8 8-8 8-8-8z" fill="#fdf0b0" stroke="#5b4636" stroke-width="2"/>'),
  たまご: '<ellipse cx="16" cy="16" rx="10" ry="13" fill="#fff" stroke="#5b4636" stroke-width="2"/><circle cx="16" cy="18" r="5" fill="#f5a81c"/>',
  のり: '<path d="M8 4h16v24H8z" fill="#22432f" stroke="#111" stroke-width="2"/>',
  ねぎ: [[10, 10], [22, 14], [13, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="none" stroke="#3f8f3a" stroke-width="4"/>`).join(""),
  チャーシュー: '<circle cx="16" cy="16" r="13" fill="#d98a6a" stroke="#5b4636" stroke-width="2"/><path d="M16 16a3 3 0 1 1 3 3 6 6 0 1 1-4-10 9 9 0 0 1 9 9" fill="none" stroke="#fbe3d0" stroke-width="2"/>',
};

function element(tag, text, parent, props) {
  const item = Object.assign(document.createElement(tag), props);
  item.append(text);
  parent?.append(item);
  return item;
}

function picture(name, parent) {
  const item = element("span", "", parent, { className: "ramen-pick" });
  item.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[name]}</svg>`;
  item.append(name);
  return item;
}

export class RamenPanel {
  /**
   * looks は町の住人の姿の並び、spot はお客さんが立つ場所。
   * onPay は1杯ごとの保存、onFinish は時間いっぱい手伝い終えたとき、say は閉じたあとの知らせ。
   */
  constructor({ scene, looks, spot, wallet, onPay, onFinish, onClose, say }) {
    this.scene = scene;
    this.looks = looks;
    this.spot = spot;
    this.wallet = wallet;
    this.onPay = onPay;
    this.onFinish = onFinish;
    this.say = say;
    this.views = new Map();
    this.guest = null;
    this.shift = null;
    this.shown = "";
    // 途中でやめたときも、作った杯数と稼ぎを見せてから閉じる
    byId("ramen-close").addEventListener("click", () => (this.playing ? this.quit() : onClose()));
  }

  get playing() {
    return Boolean(this.shift && !this.shift.over);
  }

  get open() {
    return !byId("ramen").hidden;
  }

  get box() {
    return byId("ramen").getBoundingClientRect();
  }

  /** お手伝いのほかに選べる項目を、{ name, note, pick } の並びで受け取って、選ぶ画面を出す。 */
  offer(...others) {
    this.choices = [...others, { name: "お手伝い", note: "90秒、注文どおりに作る", pick: () => this.start(), stay: true }];
    this.show(null);
  }

  start() {
    this.show(new RamenShift(this.wallet));
  }

  show(shift) {
    this.shift = shift;
    this.shown = "";
    this.result = "";
    byId("ramen").hidden = false;
    document.body.classList.add("cooking");
    this.render();
  }

  hide() {
    if (!this.open) return;
    const { shift } = this;
    if (this.playing) {
      shift.quit();
      this.say(`お手伝いをやめたよ。${shift.bowls}杯で ${shift.earned}円`);
    }
    this.shift = null;
    this.stand(null);
    byId("ramen").hidden = true;
    document.body.classList.remove("cooking");
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
  }

  /** 数字のキーで、並んでいる順に選ぶ。 */
  press(index) {
    /** @type {HTMLElement} */ (byId("ramen-items").children[index])?.click();
  }

  act(change) {
    change();
    this.render();
  }

  serve() {
    const served = this.shift.serve();
    if (!served) return;
    this.onPay();
    const { correct, pay } = served;
    this.result = !correct ? "ちがったみたい…（0円）" : pay ? `おいしい！ +${pay}円` : "おいしい！";
    this.render();
  }

  quit() {
    this.shift.quit();
    this.render();
  }

  update(dt, night) {
    if (!this.open) return;
    const { playing } = this;
    this.shift?.update(dt);
    if (playing && !this.playing) this.onFinish();
    this.render();
    const { guest } = this;
    if (!guest) return;
    guest.walked = Math.min(1, guest.walked + dt / ENTER_SECONDS);
    Object.assign(guest.view.state, { x: this.spot.x - (1 - guest.walked) * ENTER_DISTANCE, moving: guest.walked < 1 });
    guest.view.character.setNight(night);
    guest.view.update(dt);
  }

  /** お客さんを入れ替える。null ならいなくなる。 */
  stand(look, number) {
    if (this.guest?.number === number) return;
    this.guest?.view.object.removeFromParent();
    this.guest = null;
    if (!look) return;
    if (!this.views.has(look)) {
      this.views.set(look, new VillagerView({}, this.looks[VILLAGER_LOOKS.indexOf(look)], 0, []));
    }
    const view = this.views.get(look);
    Object.assign(view.state, { x: this.spot.x - ENTER_DISTANCE, z: this.spot.z, heading: GUEST_HEADING, height: 0, moving: true });
    this.scene.add(view.object);
    this.guest = { view, number, walked: 0 };
  }

  /** 毎コマ呼ぶ。ボタンは作り直すと押している途中の指が外れるので、手順が進んだときだけ作り直す。 */
  render() {
    const { shift } = this;
    const step = shift?.step ?? "menu";
    const { playing } = this;
    byId("ramen").dataset.step = step;
    byId("ramen-time").textContent = playing ? `${Math.ceil(shift.left)}秒` : "";
    byId("ramen-money").textContent = shift ? `${shift.earned}円` : "";
    byId("ramen-close").firstChild.textContent = playing ? "やめる" : "閉じる";
    this.stand(playing ? shift.order.guest : null, playing ? shift.guests : undefined);
    if (step === "noodle") this.showBoil();

    const state = [step, shift?.guests, shift?.soup, shift?.boil === null, shift?.toppings.join()].join();
    if (state === this.shown) return;
    this.shown = state;
    byId("ramen-order").hidden = !playing;
    byId("ramen-boil").hidden = step !== "noodle";
    if (playing) this.showOrder();
    byId("ramen-guide").textContent = this.guide(step);
    const buttons = this.buttons(step);
    byId("ramen-items").replaceChildren(...buttons);
    // キーだけで続けて選べるようにする
    (shift?.ready ? buttons.at(-1) : buttons[0])?.focus({ preventScroll: true });
  }

  showOrder() {
    const { soup, toppings, large } = this.shift.order;
    const box = byId("ramen-order");
    box.replaceChildren();
    element("b", large ? "ごちゅうもん（大盛り）" : "ごちゅうもん", box);
    picture(soup, box);
    toppings.forEach((name) => picture(name, box));
  }

  showBoil() {
    const { from, to } = this.shift.boilRange;
    const [good, fill] = /** @type {HTMLCollectionOf<HTMLElement>} */ (byId("ramen-boil").children);
    Object.assign(good.style, { left: `${(from / BOIL_LIMIT) * 100}%`, width: `${((to - from) / BOIL_LIMIT) * 100}%` });
    fill.style.width = `${((this.shift.boil ?? 0) / BOIL_LIMIT) * 100}%`;
  }

  guide(step) {
    const { shift, result } = this;
    if (step === "menu") return "料理番「なにをする？」";
    if (step === "over") {
      const full = shift.earned >= LIMIT ? "（今回はここまで！）" : "";
      return `おつかれさま！ 作ったのは${shift.bowls}杯（注文どおり${shift.served}杯）。${shift.earned}円かせいだよ${full}`;
    }
    const next = step === "soup" ? "スープをえらぼう"
      : step === "noodle" ? (shift.boil === null ? "麺をゆで始めよう" : "線の所で上げよう")
        : `麺は${shift.boiled}。具を${shift.order.toppings.length}つ入れよう`;
    return step === "soup" && result ? `${result} 次は${next}` : next;
  }

  buttons(step) {
    const { shift } = this;
    const button = (content, onClick, props) => {
      const item = element("button", content, null, { type: "button", ...props });
      item.addEventListener("click", onClick);
      return item;
    };
    if (step === "menu") {
      return this.choices.map(({ name, note, pick, stay }) => {
        const item = button(element("b", name), () => {
          if (!stay) this.hide();
          pick();
        }, { className: "ramen-wide" });
        element("small", note, item);
        return item;
      });
    }
    if (step === "over") return [button("もう一度", () => this.start(), { className: "ramen-wide" })];
    if (step === "soup") return SOUPS.map((soup) => button(picture(soup), () => this.act(() => shift.chooseSoup(soup))));
    if (step === "noodle") {
      return [button(shift.boil === null ? "ゆで始める" : "上げる！", () => this.act(() => shift.pressNoodle()), { className: "ramen-wide" })];
    }
    const toppings = TOPPINGS.map((name) => {
      const item = button(picture(name), () => this.act(() => shift.toggle(name)));
      item.setAttribute("aria-pressed", String(shift.toppings.includes(name)));
      return item;
    });
    return [...toppings,
      button("どうぞ！", () => this.serve(), { className: "ramen-wide", disabled: !shift.ready })];
  }
}
