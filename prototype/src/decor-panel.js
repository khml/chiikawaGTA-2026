// 部屋の「もようがえ」の画面。場所を選ぶと、そこに置ける持ち物が並ぶ。
import { ALL_SPOTS, choicesFor, themesIn } from "./decor.ts";

const byId = (id) => document.getElementById(id);
const THEME = { id: "theme", name: "壁と床の色" };

function button(name, note, onClick) {
  const item = document.createElement("button");
  const title = document.createElement("b");
  title.textContent = name;
  item.append(title);
  if (note) {
    const small = document.createElement("small");
    small.textContent = note;
    item.append(small);
  }
  item.addEventListener("click", onClick);
  return item;
}

export class DecorPanel {
  /** onLook(spot) は、選んだ場所が見えるように視点を動かすため。壁と床の色を選ぶときは呼ばない。 */
  /** spots() は、いまの部屋の飾る場所。 */
  constructor(shop, album, { decor, roomId, spots, onChange, onLook, onClose }) {
    this.shop = shop;
    this.album = album;
    this.decor = decor;
    this.roomId = roomId;
    this.spots = spots;
    this.onChange = onChange;
    this.onLook = onLook;
    this.place = null;
    byId("decor-close").addEventListener("click", onClose);
    byId("decor-back").addEventListener("click", () => this.choosePlace(null));
  }

  get places() {
    return [...this.spots(), THEME];
  }

  get open() {
    return !byId("decor").hidden;
  }

  get box() {
    return byId("decor").getBoundingClientRect();
  }

  show() {
    this.place = null;
    byId("decor").hidden = false;
    document.body.classList.add("decorating");
    this.render();
  }

  hide() {
    byId("decor").hidden = true;
    document.body.classList.remove("decorating");
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
  }

  choosePlace(place) {
    const last = this.place;
    this.place = place;
    if (place && place !== THEME && place !== last) this.onLook(place);
    this.render();
    // 並びが入れ替わると、選んでいたボタンが消えて、キーで続けて選べなくなる
    const buttons = /** @type {HTMLElement[]} */ ([...byId("decor-items").children]);
    (buttons.find((b) => b.getAttribute("aria-pressed") === "true") ?? buttons[this.places.indexOf(last)] ?? buttons[0])?.focus();
    byId("decor").scrollTop = 0;
  }

  /** 写真の壁は、丸いおうちだけにある。 */
  get walls() {
    return this.roomId() === "home" ? this.album.walls : {};
  }

  /** その場所に今ある物。 */
  current(place) {
    const room = this.decor.of(this.roomId());
    return (place === THEME ? room.theme : this.walls[place.id] ?? room.spots[place.id]) ?? null;
  }

  choices(place) {
    if (place === THEME) return themesIn(this.shop.owned);
    const photos = place.fits === "wall" && this.roomId() === "home" ? this.album.list.map(({ id, data }, i) => ({ id, data, name: `写真${i + 1}` })) : [];
    return [...choicesFor(place.id, this.shop.owned), ...photos];
  }

  put(place, itemId) {
    const id = this.roomId();
    if (place === THEME) this.decor.paint(id, itemId);
    // 写真の id は数で、家具の id は文字。壁にはどちらか一方だけを残す
    else if (typeof itemId === "number") {
      this.decor.decorate(id, place.id, null);
      this.album.hang(place.id, itemId);
    } else {
      if (this.walls[place.id]) this.album.hang(place.id, null);
      this.decor.decorate(id, place.id, itemId);
    }
    this.onChange();
    this.choosePlace(place);
  }

  render() {
    const { place, shop } = this;
    const anything = this.places.some((p) => this.choices(p).length);
    byId("decor-back").hidden = !place;
    byId("decor-guide").textContent = !anything ? "飾れる物を、まだ持っていないよ。お店で家具を買えるよ"
      : !place ? "飾る場所を選んでね"
        : this.choices(place).length ? `${place.name}：飾る物を選んでね`
          : `${place.name}：ここに飾れる物は、お店で買えるよ${place.fits === "wall" && this.roomId() === "home" ? "。写真を撮っても飾れるよ" : ""}`;
    byId("decor-items").replaceChildren(...(place ? this.choiceButtons(place) : this.places.map((p) => {
      const item = this.choices(p).find(({ id }) => id === this.current(p));
      return button(p.name, item?.name ?? (p === THEME ? "元の色" : "なし"), () => this.choosePlace(p));
    })));
    byId("decor-items").setAttribute("aria-label", place ? `${place.name}に飾る物` : "飾る場所");
    byId("decor").dataset.place = place?.id ?? "";
    byId("decor-unsaved").hidden = Boolean(shop.storage) && this.decor.kept && (this.album.kept || !Object.keys(this.album.walls).length);
  }

  choiceButtons(place) {
    const now = this.current(place);
    const none = { id: null, name: place === THEME ? "元の色" : "なし" };
    return [none, ...this.choices(place)].map(({ id, name, data }) => {
      const elsewhere = id && place !== THEME && ALL_SPOTS.find((spot) => spot !== place && this.current(spot) === id);
      const item = button(name, elsewhere ? `いまは${elsewhere.name}` : "", () => this.put(place, id));
      if (data) item.prepend(Object.assign(new Image(), { src: data, alt: "" }));
      item.setAttribute("aria-pressed", String(id === now));
      return item;
    });
  }
}
