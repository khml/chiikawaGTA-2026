// 図鑑の画面とお礼。釣りと虫とりは record で残し、貝は依頼を見守って残す。
import { creatureSvg } from "../creature-art.ts";
import { creatureOf, CREATURES, KINDS, pickCreature, PLACES, TIMES } from "../creatures.ts";
import { FURNITURE } from "../decor.ts";
import { openDrawer } from "../drawer.ts";
import { createShellWatch, FieldGuide } from "../field-guide.ts";
import { createSheet, element } from "../sheet.js";

// 町の知らせが消えるまで
const TOAST_SECONDS = 3.2;

const STYLE = `
#field-guide ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 6px; }
#field-guide h3 { margin: 10px 0 4px; font-size: 14px; }
#field-guide p { margin: 4px 0; font-size: 13px; }
#field-guide li { padding: 4px; border: 1px solid #e4e4e4; border-radius: 8px; text-align: center; font-size: 12px; line-height: 1.3; overflow-wrap: anywhere; }
#field-guide svg { display: block; width: 100%; max-width: 64px; margin: 0 auto; }
#field-guide .unknown svg { filter: brightness(0); opacity: .28; }
#field-guide .tabs { display: flex; gap: 8px; margin: 4px 0 8px; }
#field-guide .tabs button { flex: 1; }
#field-guide ul.nooks { grid-template-columns: 1fr; }
#field-guide ul.nooks li { padding: 6px 8px; text-align: left; font-size: 14px; }
`;

export function create(town) {
  const guide = new FieldGuide(openDrawer(town.storage, "field-guide"));
  const watchShells = createShellWatch();
  const messages = [];
  let quiet = 0;
  element("style", STYLE, document.head);
  const sheet = createSheet({ id: "field-guide", title: "図鑑" });
  // 「☰」の一覧はいっぱいなので、場所の一覧は図鑑の中で切り替える
  const PAGES = [["creatures", "いきもの"], ["nooks", "ひみつの場所"]];
  let page = "creatures";

  function renderTabs() {
    const tabs = element("div", "", sheet.body, { className: "tabs" });
    for (const [id, label] of PAGES) {
      const button = element("button", label, tabs, { type: "button" });
      button.setAttribute("aria-pressed", String(page === id));
      button.addEventListener("click", () => {
        page = id;
        render();
      });
    }
  }

  function render() {
    const next = guide.nextReward;
    sheet.body.replaceChildren();
    renderTabs();
    if (page === "nooks") return town.features.get("nooks").render(sheet.body);
    element("p", next ? `${guide.size} / ${CREATURES.length}種類（${next.count}種類でお礼）` : `${guide.size} / ${CREATURES.length}種類。ぜんぶそろった！`, sheet.body);
    element("p", "お店の竿と網で、つかまえられるよ。舟を止めても釣れるよ", sheet.body);
    for (const [kind, name] of Object.entries(KINDS)) {
      element("h3", name, sheet.body);
      const list = element("ul", "", sheet.body);
      for (const creature of CREATURES.filter((c) => c.kind === kind)) {
        const count = guide.countOf(creature.id);
        const card = element("li", "", list, { className: count ? "" : "unknown" });
        card.innerHTML = creatureSvg(creature);
        element("b", count ? creature.name : "？？？", card);
        element("small", PLACES[creature.place], card);
        element("small", TIMES[creature.time], card);
        element("small", count ? `${count}${kind === "shell" ? "こ" : "ひき"}` : creature.hint, card);
      }
    }
  }

  function open() {
    if (sheet.open) return sheet.hide();
    if (town.occupied) return town.say("いまは、図鑑を開けないよ");
    render();
    sheet.show();
  }

  function reward() {
    for (const { count, gift } of guide.dueRewards(town.shop.owned)) {
      town.shop.receive(gift);
      town.save();
      const { name } = FURNITURE.find(({ id }) => id === gift);
      messages.push(`図鑑が${count}種類に！ お礼の「${name}」をもらったよ`);
    }
  }

  town.addMenu("図鑑", open);
  town.addKey("KeyB", open);
  reward();

  return {
    id: "field-guide",
    guide,
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    /** 見つけた物を残し、初めてなら true。 */
    record(id) {
      const isNew = guide.add(id);
      if (isNew) reward();
      return isNew;
    },
    step(dt, { paused }) {
      // 画面を開いている間は知らせが隠れるので、閉じてから出す
      if (paused) return;
      const picked = watchShells(town.board);
      if (picked) {
        for (let i = 0; i < picked.count; i++) {
          const { id } = pickCreature(picked.place, town.night, guide.found);
          if (this.record(id)) messages.unshift(`図鑑に「${creatureOf(id).name}」が増えたよ`);
        }
        // 成功と報酬の知らせを読めるようにする
        if (picked.finished) quiet = TOAST_SECONDS;
      }
      quiet -= dt;
      if (quiet > 0 || !messages.length) return;
      town.say(messages.shift());
      quiet = TOAST_SECONDS;
    },
  };
}
