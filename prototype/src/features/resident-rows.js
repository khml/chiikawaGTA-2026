// 時間で移らない持ち場の住人は routine の一覧に入らないので、掲示板に居場所と案内を足す。
import { element } from "../sheet.js";
import { RESIDENT_VOICES } from "../voices.ts";

/** areaId のエリアの持ち場の住人を、title の見出しで掲示板に並べる。行には data-<areaId> が付く。 */
export function addResidentRows(town, areaId, title) {
  const found = town.views.filter(({ area }) => area.id === areaId)
    .flatMap(({ area, people }) => people.filter(({ state }) => state.post).map(({ state }) => ({ area, v: state })));

  town.notice.addRows((list) => {
    if (!found.length) return;
    element("li", title, list, { className: "area" });
    for (const { area, v } of found) {
      const item = element("li", "", list);
      item.dataset[areaId] = v.who;
      const words = element("div", "", item);
      const { name } = RESIDENT_VOICES[v.who];
      element("b", `${name}（${area.name}）`, words);
      element("small", "いつもの持ち場にいる", words);
      const button = element("button", "案内する", item, { type: "button" });
      button.setAttribute("aria-label", `案内する：${name}`);
      button.addEventListener("click", () => {
        town.notice.hide();
        town.features.get("route")?.guideTo({ id: `resident:${v.who}`, label: name, point: () => v });
      });
    }
  });
}
