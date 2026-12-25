// 町の外から中を見る窓口。足した遊びに渡す town と、開発者ツールと自動テストが使う game。
import { openStorage } from "../shop.ts";
import { onKey } from "./keys.ts";

/**
 * 足した遊びに渡す、町の窓口。parts の物は、そのまま見せる。
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens,
 *   features: import("../features.ts").Features, clock: import("../daytime.ts").DayClock, flight: import("../flying.ts").Flight,
 *   hud: import("../hud.js").MissionHud, shop: import("../shop.ts").Shop,
 *   touchMenu: ReturnType<typeof import("../touch-menu.js").createTouchMenu>, parts: Record<string, any>,
 * }} options
 */
export function openTown({ crew, around, screens, features, clock, flight, hud, shop, touchMenu, parts }) {
  const { indoors, notice } = screens;
  const extras = {
    clock, flight, hud, shop, indoors, notice,
    storage: openStorage(),
    get active() { return crew.active; },
    get leader() { return crew.leader; },
    get together() { return crew.together; },
    get driving() { return crew.driving; },
    /** 運転中の車に乗っているキャラ。先頭が運転手。 */
    get seated() { return crew.driving ? crew.seated : []; },
    get board() { return around.board; },
    get here() { return around.area; },
    get near() { return around.near; },
    get night() { return clock.night; },
    get concert() { return screens.concert.active; },
    /** ラーメン屋のお手伝いの間は true。 */
    get cooking() { return screens.ramen.open; },
    get photoShots() { return screens.photo.shots; },
    /** 遊びが足した、通れない物。 */
    get solids() { return features.solids; },
    /** ほかの遊びや画面の途中で、新しい遊びを始められない間は true。 */
    get occupied() {
      return Boolean(crew.driving || around.board.active || screens.concert.active || screens.meal.active || flight.flyer || screens.photo.open
        || screens.shop.open || screens.decor.open || screens.ramen.open || notice.open || features.open || features.busy);
    },
    obstacles: () => around.obstacles(),
    movers: () => around.movers(),
    /** spot は meal-view.js の start と同じ。操作中の子と、いっしょにいる仲間が食べる。 */
    eat: (spot) => screens.meal.start(spot, crew.leader, crew.companions),
    /** ほかの遊びは features.get(id) で呼ぶ。 */
    features,
    say: (text) => hud.say(text),
    /** いま出ている知らせの文字。出ていなければ null。 */
    get said() { return hud.shown; },
    /** お金と買った物を残す。遊びの記録は drawer.ts に残す。 */
    save: () => shop.save(),
    /** 「☰」に項目を足し、ボタンを返す。PCには「☰」がないので、addKey も使う。 */
    addMenu(label, action) {
      const item = touchMenu.addItem(action);
      item.textContent = label;
      return item;
    },
    addKey: onKey,
  };
  // 展開すると、読むたびに変わる値が作ったときの値に固まる
  return Object.defineProperties({ ...parts }, Object.getOwnPropertyDescriptors(extras));
}

/**
 * 開発者ツールと自動テストから状態を確かめるための窓口。
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens,
 *   clock: import("../daytime.ts").DayClock, frames: ReturnType<typeof import("./frames.js").startFrames>, parts: Record<string, any>,
 * }} options
 */
export function openGame({ crew, around, screens, clock, frames, parts }) {
  const { indoors, notice, meal, concert } = screens;
  const { drawn, rendererName, advance, prepareAll } = frames;
  const extras = {
    clock, notice, meal, concert, drawn, advance, prepareAll,
    renderer: rendererName,
    get night() { return clock.night; },
    get indoors() { return indoors.active; },
    get room() { return indoors.room?.id ?? null; },
    get area() { return around.area; },
    get board() { return around.board; },
    get obstacles() { return around.obstacles(); },
    get traffic() { return around.views[around.here].traffic; },
    get villagers() { return around.views[around.here].villagers; },
    get active() { return crew.active; },
    get together() { return crew.together; },
    get driving() { return crew.cars.indexOf(crew.driving); },
  };
  return Object.defineProperties({ ...parts }, Object.getOwnPropertyDescriptors(extras));
}
