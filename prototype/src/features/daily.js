// 日替わりの依頼を掲示板に並べて受け付け、写真と釣りの出来事を依頼へ伝える。決まりは daily.ts。
import { DailyLog, dailiesFor, dayKeyOf } from "../daily.ts";
import { openDrawer } from "../drawer.ts";
import { finish } from "../piecemeal.ts";
import { element } from "../sheet.js";

export function create(town) {
  const log = new DailyLog(openDrawer(town.storage, "daily"));
  let day = null;
  let today = [];
  let extras = [];
  /** 作りかけの一覧。道のりを何十本も測るので、要るときまでに少しずつ作る。 */
  let making = null;
  let shots = town.photoShots;

  /** 確認のときは、URLの #day=2026-12-24 で日付を固定できる。 */
  const dayNow = () => {
    const fixed = new URLSearchParams(location.hash.slice(1)).get("day");
    return /^\d{4}-\d\d-\d\d$/.test(fixed ?? "") ? fixed : dayKeyOf(new Date());
  };

  function* listOf(date, rod) {
    const list = yield* dailiesFor.steps(date, town.world, { rod });
    for (const { type, mission } of list) mission.claim = () => log.claim(date, type);
    return list;
  }

  function* make(rods, taken) {
    const list = yield* listOf(day, rods.get(day));
    // 日をまたいで開き直しても続けられるよう、受けた日の依頼を先に置く（題は日が違っても同じ）
    const earlier = taken && taken.day !== day ? (yield* listOf(taken.day, rods.get(taken.day))).filter(({ type }) => type === taken.type) : [];
    today = list;
    extras = [...earlier, ...list].map(({ mission }) => mission);
  }

  function ready() {
    if (making) finish(making);
    making = null;
  }

  function rebuild() {
    day = dayNow();
    const { taken } = log;
    // 釣り竿の有無は、初めて見たときの分を残す決まりなので、後回しにしない
    const rods = new Map([day, ...(taken ? [taken.day] : [])].map((date) => [date, log.rodOn(date, town.shop.owned.has("rod"))]));
    const mine = (making = make(rods, taken));
    town.later.add((function* () {
      while (making === mine && !mine.next().done) yield;
      if (making === mine) making = null;
    })());
  }

  const refresh = () => dayNow() !== day && rebuild();

  function accept(date, { type, mission }) {
    if (town.board.active || log.done(date, type)) return;
    log.take(date, type);
    rebuild();
    town.board.requested = mission;
    town.notice.hide();
  }

  town.notice.addRows((list) => {
    refresh();
    ready();
    const heading = element("li", "今日の依頼", null, { className: "area" });
    const rows = today.map((daily) => {
      const { type, about, mission } = daily;
      const date = day;
      const item = element("li", "", null, { className: "daily-row" });
      item.dataset.daily = type;
      const words = element("div", "", item);
      element("b", mission.title, words);
      element("small", about, words);
      const done = log.done(date, type);
      element("small", done ? "できたよ。ありがとう！" : `報酬 ${mission.reward}円・時間 ${mission.seconds}秒`, words);
      const button = element("button", done ? "おしまい" : "受ける", item, { type: "button", disabled: done || town.board.active });
      button.setAttribute("aria-label", `受ける：${mission.title}`);
      button.addEventListener("click", () => accept(date, daily));
      return item;
    });
    list.prepend(heading, ...rows);
  });

  for (const board of town.boards) Object.defineProperty(board, "extras", { get: () => (ready(), extras) });
  refresh();

  return {
    id: "daily",
    every: 1 / 15,
    get day() { return day; },
    get today() { return ready(), today; },
    step() {
      refresh();
      const taken = town.photoShots;
      if (taken !== shots) {
        shots = taken;
        town.board.play?.snapped?.(town.leader.position);
      }
    },
  };
}
