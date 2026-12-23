// 町に足した遊びが使う、共通の画面の枠。見た目は index.html の .sheet。

/** 部品を1つ作る。text は文字か部品。 */
export function element(tag, text = "", parent = null, props = {}) {
  const item = Object.assign(document.createElement(tag), props);
  item.append(text);
  parent?.append(item);
  return item;
}

/**
 * onClose は、閉じるたびに1回呼ばれる。body に中身を入れてから show する。
 * @param {{ id: string, title: string, onClose?: () => void }} options
 */
export function createSheet({ id, title, onClose }) {
  const panel = element("section", "", document.body, { id, className: "panel sheet", hidden: true });
  panel.setAttribute("aria-label", title);
  const header = element("header", "", panel);
  const heading = element("b", title, header);
  const close = element("button", "閉じる", header, { type: "button" });
  element("span", "（E）", close, { className: "key" });
  const body = element("div", "", panel);

  function hide() {
    if (panel.hidden) return;
    panel.hidden = true;
    document.body.classList.remove("reading");
    // 閉じたボタンに焦点が残ると、スペースのジャンプが届かない
    /** @type {HTMLElement} */ (document.activeElement)?.blur();
    onClose?.();
  }
  close.addEventListener("click", hide);

  return {
    body,
    hide,
    get open() { return !panel.hidden; },
    get box() { return panel.getBoundingClientRect(); },
    show(name = title) {
      heading.textContent = name;
      panel.hidden = false;
      panel.scrollTop = 0;
      document.body.classList.add("reading");
    },
  };
}
