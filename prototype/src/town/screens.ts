// 町の上に開く画面と、町を離れる遊び。作る順がばらばらなので、できた物から入れる。
// 起動の途中に押されたキーも来るので、まだ無い画面は null のまま読めるようにする。
import type { ConcertView } from "../concert-view.js";
import type { DecorPanel } from "../decor-panel.js";
import type { createIndoors } from "../indoors.js";
import type { MealView } from "../meal-view.js";
import type { createNotice } from "../notice-panel.js";
import type { createPhotoMode } from "../photo-mode.js";
import type { RamenPanel } from "../ramen-panel.js";
import type { ShopPanel } from "../shop-panel.js";

export class Screens {
  shop: ShopPanel | null = null;
  notice: ReturnType<typeof createNotice> | null = null;
  ramen: RamenPanel | null = null;
  decor: DecorPanel | null = null;
  photo: ReturnType<typeof createPhotoMode> | null = null;
  meal: MealView | null = null;
  concert: ConcertView | null = null;
  indoors: ReturnType<typeof createIndoors> | null = null;
}
