// 町の上に開く画面と、町を離れる遊び。作る順がばらばらなので、できた物から入れる。
// 起動の途中に押されたキーも来るので、まだ無い画面は null のまま読めるようにする。
export class Screens {
  constructor() {
    /** @type {import("../shop-panel.js").ShopPanel | null} */
    this.shop = null;
    /** @type {ReturnType<typeof import("../notice-panel.js").createNotice> | null} */
    this.notice = null;
    /** @type {import("../ramen-panel.js").RamenPanel | null} */
    this.ramen = null;
    /** @type {import("../decor-panel.js").DecorPanel | null} */
    this.decor = null;
    /** @type {ReturnType<typeof import("../photo-mode.js").createPhotoMode> | null} */
    this.photo = null;
    /** @type {import("../meal-view.js").MealView | null} */
    this.meal = null;
    /** @type {import("../concert-view.js").ConcertView | null} */
    this.concert = null;
    /** @type {ReturnType<typeof import("../indoors.js").createIndoors> | null} */
    this.indoors = null;
  }
}
