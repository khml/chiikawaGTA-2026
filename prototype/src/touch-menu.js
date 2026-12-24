// タッチ画面で景色を広く見せるため、たまに使う操作を、キャラの丸いボタンと「☰」にしまう。
import { copyFace } from "./faces.js";
import { talentOf } from "./talents.ts";
import { onPress } from "./touch.js";

const byId = (id) => document.getElementById(id);

/** toggle を押すと開く一覧。add した項目は、選ぶと一覧を閉じる。 */
export function popup(toggle, panel) {
  const show = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", open);
  };
  onPress(toggle, () => show(panel.hidden));
  // スティックと運転のボタンは外側に数えない。開いたまま歩いたり運転したりできるようにするため。
  // 捕捉の段階で受けるのは、途中で伝わりを止める部品に触れても閉じるため
  addEventListener("pointerdown", (event) => {
    if (!/** @type {Element} */ (event.target).closest?.(`#${toggle.id}, #${panel.id}, #stick-zone, #buttons`)) show(false);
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
 * 顔の絵は、showFace で1人ずつ足す。絵が無いキャラは、名前を書く。
 * 返り値の addItem(action) は「☰」に項目を足してボタンを返すので、呼ぶ側が文字を入れる。
 */
export function createTouchMenu(cast, { select, gather, toggleNight }) {
  const who = byId("who-button");
  const faces = cast.map(() => null);
  const picture = (i) => {
    const canvas = copyFace(faces[i]);
    canvas.ariaHidden = "true";
    return canvas;
  };
  let active = 0;
  let gathered = false;
  const describe = () =>
    who.setAttribute("aria-label", `${cast[active].name}を操作中${gathered ? "（集合中）" : ""}。交代する`);
  const addCharacter = popup(who, byId("who-list"));
  const characters = cast.map(({ name }, i) => {
    const item = addCharacter(() => select(i));
    item.append(name);
    item.dataset.talent = talentOf(name).label;
    return item;
  });

  // 名前の上に顔を重ねる。描いた絵が透明になる端末でも、誰なのかが分かる
  const showWho = () => who.replaceChildren(cast[active].name, ...(faces[active] ? [picture(active)] : []));

  const addItem = popup(byId("menu-button"), byId("menu"));
  const gatherItem = addItem(gather);
  const nightItem = addItem(toggleNight);

  return {
    addItem,
    get open() {
      return !byId("menu").hidden || !byId("who-list").hidden;
    },
    showActive(index) {
      active = index;
      showWho();
      describe();
      // 項目を足すと、並びの順に頼る押し方（最後は掲示板）がずれるので、CSSで書き出す
      byId("menu").dataset.talent = `${cast[index].name}：${talentOf(cast[index].name).label}`;
      characters.forEach((item, i) => item.setAttribute("aria-pressed", i === index));
    },
    /** i は cast の並びの番号。 */
    showFace(i, face) {
      faces[i] = face;
      characters[i].prepend(picture(i));
      if (i === active) showWho();
    },
    showTogether(together) {
      gatherItem.textContent = together ? "解散する" : "みんなを呼ぶ";
      who.classList.toggle("together", together);
      gathered = together;
      describe();
    },
    /** 昼と夜を切り替えられない間は、項目を出さない。 */
    holdNight(held) {
      nightItem.hidden = held;
    },
    /** 押すとどうなるかを書く。 */
    showNightToggle(label) {
      nightItem.textContent = `${label}にする`;
    },
  };
}
