// ラーメン屋のお手伝い。
import * as THREE from "three";
import { turnToward } from "../movement.ts";
import { countDone, KITCHEN_TITLE } from "../notice-board.ts";
import { RamenPanel } from "../ramen-panel.js";

/** お店のあるエリアを外した町では、kitchen が undefined になる。 */
export function findKitchen(areas) {
  const area = areas.find((a) => a.kitchen);
  const kitchen = area?.kitchen;
  return { kitchen, guestSpot: kitchen && { x: kitchen.guest.x + area.center.x, z: kitchen.guest.z + area.center.z } };
}

/**
 * @param {{
 *   screens: import("./screens.js").Screens, scene: THREE.Scene, looks: any[], guestSpot: { x: number, z: number } | undefined, wallet: any,
 *   shop: import("../shop.js").Shop, view: import("./build.js").View, clock: import("../daytime.js").DayClock,
 *   characters: import("../character.js").Character[], say: (text: string) => void,
 * }} parts
 */
export function createCooking({ screens, scene, looks, guestSpot, wallet, shop, view, clock, characters, say }) {
  const panel = new RamenPanel({
    scene, looks, spot: guestSpot, wallet,
    onPay: () => shop.save(), onClose: () => panel.hide(), say,
    onFinish: () => {
      countDone(wallet, KITCHEN_TITLE);
      shop.save();
    },
  });
  screens.ramen = panel;

  /** お手伝い中は町の時間を止め、カウンターの前のお客さんを斜め前から映す。 */
  return function stepCooking(dt) {
    panel.update(dt, clock.night);
    // 操作中のキャラと仲間がお客さんに重ならないようにする
    characters.forEach((c) => (c.object.visible &&= Math.hypot(c.position.x - guestSpot.x, c.position.z - guestSpot.z) > 4));
    view.yaw = turnToward(view.yaw, 0.7, dt * 4);
    view.pitch = THREE.MathUtils.damp(view.pitch, 0.2, 5, dt);
    return { focus: { x: guestSpot.x, y: 0.8, z: guestSpot.z }, distance: 3.6 };
  };
}
