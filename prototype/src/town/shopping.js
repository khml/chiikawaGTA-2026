// お店とガレージ。買った物と着けた物を、キャラと車の姿に写す。
import * as THREE from "three";
import { CAST } from "../cast.js";
import { Garage, topSpeedOf } from "../car-types.js";
import { openDrawer } from "../drawer.js";
import { turnToward } from "../movement.js";
import { openStorage, Shop } from "../shop.js";
import { ShopPanel } from "../shop-panel.js";

/**
 * leader は、いま操作しているキャラの番号を返す。お店はキャラの状態より先に作るので、関数で受け取る。
 * @param {{
 *   wallet: any, screens: import("./screens.js").Screens, cars: import("../car.js").Car[], spare: import("../car.js").Car,
 *   characters: import("../character.js").Character[], leader: () => number,
 * }} parts
 */
export function createShopping({ wallet, screens, cars, spare, characters, leader }) {
  const shop = new Shop(wallet, CAST.length, openStorage());
  const panel = new ShopPanel(shop, { onChange: applyPurchases, onClose: () => panel.hide() });
  screens.shop = panel;
  const garage = new Garage(wallet, openDrawer(openStorage(), "garage"));

  function applyPurchases() {
    characters.forEach((character, i) => character.wear(shop.outfit(i, i === leader() ? panel.trying : null)));
    garage.syncGold(shop.isOn("gold"));
    cars.forEach((car, i) => {
      // 代わってもらった車は、ガレージで飾った姿にも金色にもしない
      if (car !== spare) {
        car.setStyle(garage.styleOf(i));
        car.setColor(garage.paintOf(i, { goldOn: shop.isOn("gold"), goldOwned: shop.owned.has("gold") }));
      }
      car.topSpeed = topSpeedOf(car.traits, shop.isOn("turbo"));
    });
  }

  return { shop, garage, applyPurchases };
}

/**
 * 買い物中は時間を止め、着けた物が見えるよう正面から映す。
 * @param {{ crew: import("./crew.js").Crew, view: import("./build.js").View, stepOnFoot: ReturnType<typeof import("./on-foot.js").createWalking>["stepOnFoot"] }} parts
 */
export function createShoppingShot({ crew, view, stepOnFoot }) {
  return (dt) => {
    const { object } = crew.leader;
    object.rotation.y = turnToward(object.rotation.y, Math.PI, dt * 8);
    view.yaw = turnToward(view.yaw, Math.PI, dt * 4);
    view.pitch = THREE.MathUtils.damp(view.pitch, 0.25, 5, dt);
    return { ...stepOnFoot(dt, {}), distance: 3.4 };
  };
}
