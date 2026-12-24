// 町に足した遊びの一覧。1行ずつ足す。作り方は features.js、渡る物は town/windows.js の openTown を参照。
import { create as bakery } from "./bakery.js";
import { create as bgm } from "./bgm.ts";
import { create as boat } from "./boat.js";
import { create as ferry } from "./ferry.js";
import { create as bookshop } from "./bookshop.js";
import { create as boulevard } from "./boulevard.js";
import { create as bugs } from "./bugs.js";
import { create as bus } from "./bus.js";
import { create as busHint } from "./bus-hint.ts";
import { create as carousel } from "./carousel.js";
import { create as daily } from "./daily.js";
import { create as fieldGuide } from "./field-guide.js";
import { create as fieldPlay } from "./field-play.js";
import { create as fishing } from "./fishing.js";
import { create as friends } from "./friends.js";
import { create as garage } from "./garage.js";
import { create as resume } from "./resume.js";
import { create as river } from "./river.js";
import { create as riverPlay } from "./river-play.js";
import { create as riverSeason } from "./river-season.js";
import { create as route } from "./route.js";
import { create as routine } from "./routine.js";
import { create as save } from "./save.js";
import { create as seasonFestival } from "./season-festival.js";
import { create as sled } from "./sled.js";
import { create as snackBar } from "./snack-bar.js";
import { create as tidepool } from "./tidepool.js";
import { create as loose } from "./loose.js";
import { create as mountain, createSettle as mountainSettle } from "./mountain.js";
import { create as mountainLife } from "./mountain-life.js";
import { create as nooks } from "./nooks.js";
import { create as stories } from "./stories.js";
import { create as storefronts } from "./storefronts.js";
import { create as forestTouch } from "./forest-touch.js";
import { create as treehouse, createSettle as treehouseSettle } from "./treehouse.js";
import { create as tourBus } from "./tour-bus.js";
import { create as tower, createSettle as towerSettle } from "./tower.js";
import { create as village } from "./village.ts";
import { create as villageLife } from "./village-life.js";
import { create as weather } from "./weather.js";
import { create as welcome } from "./welcome.js";
import { create as works } from "./town-works.js";

/** 町を受け取って遊びを作る関数。ここに並べた順に、行動ボタンの相手と画面を調べる。 */
export const FEATURES = [
  // ほかの遊びが作るときに記録を書く前に、初めて開いた人かを調べる
  welcome,
  // 途中の依頼を探すときに、日替わりの依頼も見つかるようにする
  daily,
  // 起動直後の画面なので、あとの遊びが開いているかを見られるように先に作る
  resume,
  bgm,
  bookshop,
  storefronts,
  // 上にいる間は、仲間の動きと行動ボタンを先に引き受ける
  tower,
  treehouse,
  mountain,
  friends,
  stories,
  works,
  carousel,
  garage,
  loose,
  // 車が跳んだかは、物理の車を進めたあとに調べる
  sled,
  weather,
  (town) => {
    const view = town.views.find(({ area }) => area.id === "field");
    return view
      ? fieldPlay(town, { center: view.area.center, parent: view.detail, sails: () => view.detail.userData.sails ?? [] })
      : { id: "field-play" };
  },
  forestTouch,
  village,
  bakery,
  // 季節の一言を天気の遊びより後に書き、お祭りの言葉を残す
  seasonFestival,
  fieldGuide,
  tidepool,
  snackBar,
  nooks,
  fishing,
  bugs,
  bus,
  tourBus,
  busHint,
  boulevard,
  // 住人の居場所を、道案内と掲示板より先に決める
  routine,
  // 住人のいまの居場所の下に、山の住人を並べる
  mountainLife,
  villageLife,
  river,
  boat,
  riverPlay,
  ferry,
  riverSeason,
  route,
  save,
  towerSettle,
  treehouseSettle,
  mountainSettle,
];
