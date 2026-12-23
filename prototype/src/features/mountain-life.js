// 山の住人は時間で移らないので routine の一覧に入らない。掲示板に居場所と案内を足す。
// 山の池の水面は、起動を延ばさないように、近づいてから作る。
import { pondWater } from "../props/ground.js";
import { element } from "../sheet.js";
import { RESIDENT_VOICES } from "../voices.ts";

// 頂上の広場から見下ろす前に、水が張ってあるようにする
const POND_NEAR = 60;

export function create(town) {
  const view = town.views.find(({ area }) => area.id === "mountain");
  let dry = view?.area.local.ponds ?? [];

  function fill() {
    if (!dry.length) return;
    const { x, z } = town.leader.position;
    const { center } = view.area;
    const near = (pond) => Math.hypot(x - center.x - pond.x, z - center.z - pond.z) < POND_NEAR;
    for (const pond of dry.filter(near)) pondWater(pond, view.detail);
    dry = dry.filter((pond) => !near(pond));
  }

  const found = town.views.filter(({ area }) => area.id === "mountain")
    .flatMap(({ area, people }) => people.filter(({ state }) => state.post).map(({ state }) => ({ area, v: state })));

  town.notice.addRows((list) => {
    if (!found.length) return;
    element("li", "山の住人", list, { className: "area" });
    for (const { area, v } of found) {
      const item = element("li", "", list);
      item.dataset.mountain = v.who;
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

  return { id: "mountain-life", step: fill };
}
