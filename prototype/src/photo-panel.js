// カメラの枠とボタン、アルバムの画面。写真は WebGL の画面から作るので、ここの部品は写らない。
import { PHOTO_MAX } from "./photos.ts";
import { onPress } from "./touch.js";

const byId = (id) => document.getElementById(id);

// 隔離された画面や埋め込みの中では、押しても何も起きないことがあるので、ボタンを出さない
const canDownload = () => "download" in HTMLAnchorElement.prototype && window.self === window.top
  && (location.protocol === "file:" || window.origin !== "null");

export class PhotoPanel {
  constructor(album, { onPose, onTurn, onZoom, onShoot, onClose, onAlbumChange }) {
    this.album = album;
    this.onAlbumChange = onAlbumChange;
    this.selected = null;
    this.pending = null;
    for (const button of /** @type {HTMLCollectionOf<HTMLElement>} */ (byId("photo-poses").children)) onPress(button, () => onPose(button.dataset.pose));
    onPress(byId("photo-left"), () => onTurn(-1));
    onPress(byId("photo-right"), () => onTurn(1));
    onPress(byId("photo-near"), () => onZoom(1));
    onPress(byId("photo-far"), () => onZoom(-1));
    onPress(byId("photo-shoot"), onShoot);
    onPress(byId("photo-close"), onClose);
    onPress(byId("photo-album"), () => this.showAlbum());
    // 一覧は指で送るので、触れた瞬間に反応する onPress は使わない
    byId("album-close").addEventListener("click", () => this.closeAlbum());
    byId("album-back").addEventListener("click", () => this.select(null));
    byId("album-delete").addEventListener("click", () => this.remove());
    byId("album-replace").addEventListener("click", () => this.replace());
    byId("album-download").addEventListener("click", () => this.download());
  }

  /** 写真に写る範囲。 */
  get frame() {
    return byId("photo-frame").getBoundingClientRect();
  }

  get albumOpen() {
    return !byId("album").hidden;
  }

  show() {
    byId("photo").hidden = false;
    document.body.classList.add("photographing");
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
    this.note("");
  }

  hide() {
    this.closeAlbum();
    byId("photo").hidden = true;
    document.body.classList.remove("photographing");
  }

  showPose(pose) {
    const buttons = /** @type {HTMLCollectionOf<HTMLElement>} */ (byId("photo-poses").children);
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.pose === pose));
  }

  note(text) {
    byId("photo-note").textContent = this.album.kept ? text : `${text}　この画面では、閉じると写真が消えます`.trim();
    byId("photo-note").hidden = !byId("photo-note").textContent;
  }

  take(data) {
    if (this.album.full) {
      this.pending = data;
      this.showAlbum();
      return;
    }
    this.album.add(data);
    this.flash();
  }

  flash() {
    this.note(`撮ったよ！（${this.album.list.length}/${PHOTO_MAX}）`);
    byId("photo-frame").animate([{ background: "#fff" }, { background: "transparent" }], 250);
  }

  showAlbum() {
    byId("album").hidden = false;
    byId("photo").classList.add("reviewing-album");
    this.select(null);
  }

  closeAlbum() {
    this.pending = null;
    byId("album").hidden = true;
    byId("photo").classList.remove("reviewing-album");
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
  }

  select(id) {
    this.selected = id;
    this.render();
  }

  remove() {
    this.album.remove(this.selected);
    this.onAlbumChange();
    this.select(null);
  }

  replace() {
    this.album.add(this.pending, this.selected);
    this.onAlbumChange();
    this.closeAlbum();
    this.flash();
  }

  download() {
    const { id, data } = this.album.find(this.selected);
    Object.assign(document.createElement("a"), { href: data, download: `chiikawa-photo-${id}.jpg` }).click();
  }

  render() {
    const { album, pending } = this;
    const photo = album.find(this.selected);
    const replacing = pending !== null;
    byId("album-count").textContent = `${album.list.length}/${PHOTO_MAX}`;
    byId("album-guide").textContent = replacing ? (photo ? "この写真を消して、いま撮った写真を残すよ" : "いっぱいだよ。消す1枚を選んでね")
      : album.list.length ? "" : "まだ写真がないよ";
    byId("album-unsaved").hidden = album.kept;
    byId("album-close").textContent = replacing ? "撮った写真を捨てる" : "閉じる";
    byId("album-back").hidden = !photo;
    byId("album-one").hidden = !photo;
    byId("album-list").hidden = Boolean(photo);
    byId("album-delete").hidden = replacing;
    byId("album-replace").hidden = !replacing;
    byId("album-download").hidden = replacing || !canDownload();
    if (photo) /** @type {HTMLImageElement} */ (byId("album-image")).src = photo.data;
    byId("album-list").replaceChildren(...album.list.map(({ id, data }, i) => {
      const button = document.createElement("button");
      button.setAttribute("aria-label", `写真${i + 1}`);
      button.append(Object.assign(new Image(), { src: data, alt: "" }));
      button.addEventListener("click", () => this.select(id));
      return button;
    }));
    byId("album").scrollTop = 0;
  }
}
