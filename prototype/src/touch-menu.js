// タッチ画面で景色を広く見せるため、たまに使う操作を、キャラの丸いボタンと「☰」にしまう。
import { onPress } from "./touch.js";

const byId = (id) => document.getElementById(id);

/** toggle を押すと開く一覧。add した項目は、選ぶと一覧を閉じる。 */
function popup(toggle, panel) {
  const show = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", open);
  };
  onPress(toggle, () => show(panel.hidden));
  // スティックと運転のボタンは外側に数えない。開いたまま歩いたり運転したりできるようにするため。
  // 捕捉の段階で受けるのは、途中で伝わりを止める部品に触れても閉じるため
  addEventListener("pointerdown", (event) => {
    if (!event.target.closest(`#${toggle.id}, #${panel.id}, #stick-zone, #buttons`)) show(false);
  }, true);
  show(false);
  return (action) => {
    const item = document.createElement("button");
    onPress(item, () => {
      show(false);
      action();
    });
    panel.append(item);
    return item;
  };
}

/**
 * cast の並びと同じ順の faces を使う。
 * 返り値の addItem(action) は「☰」に項目を足してボタンを返すので、呼ぶ側が文字を入れる。
 */
export function createTouchMenu(cast, faces, { select, gather, toggleNight }) {
  const who = byId("who-button");
  const face = who.appendChild(new Image());
  face.alt = "";
  const addCharacter = popup(who, byId("who-list"));
  const characters = cast.map(({ name }, i) => {
    const item = addCharacter(() => select(i));
    const icon = new Image();
    Object.assign(icon, { src: faces[i], alt: "" });
    item.append(icon, name);
    return item;
  });

  const addItem = popup(byId("menu-button"), byId("menu"));
  const gatherItem = addItem(gather);
  const nightItem = addItem(toggleNight);

  return {
    addItem,
    showActive(index) {
      face.src = faces[index];
      who.setAttribute("aria-label", `${cast[index].name}を操作中。交代する`);
      characters.forEach((item, i) => item.setAttribute("aria-pressed", i === index));
    },
    showTogether(together) {
      gatherItem.textContent = together ? "解散する" : "みんなを呼ぶ";
      who.classList.toggle("together", together);
    },
    /** 押すとどうなるかを書く。 */
    showNightToggle(label) {
      nightItem.textContent = `${label}にする`;
    },
  };
}
