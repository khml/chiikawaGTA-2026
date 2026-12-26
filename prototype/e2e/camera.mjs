// カメラの始めの距離と、指で変えた距離が場面をまたいで保たれること。
import { door } from "./spots.mjs";
import { meadow } from "../src/areas/meadow/area.ts";
import { paths } from "./paths.mjs";
import { SCREENS } from "./screens.mjs";

export const checks = {
  files: [paths.spots, paths.frames, paths.camera, paths.driving, paths.hud, paths.walkFeel],
  suites: [{ name: "camera" }],
  more: SCREENS.map((phone) => ({ name: `camera-${phone.join("x")}`, file: "camera", phone })),
};

const { roadside, shop: SHOP } = meadow;

export default async function ({ adv, ev, ok, phone, press, shot, touch, wait }) {
  if (!phone) return ok("PCでは、始めの距離が4.2", "game.view.distance===4.2");

  const [W, H] = phone;
  /** 実際にカメラが離れている距離が、指定の距離になっているか。 */
  const placed = (distance) => `Math.abs(game.camera.position.distanceTo(game.view.target)-(${distance}))<.01`;
  const walkUpToCar = async () => {
    await ev("(()=>{const [p]=game.cars[0].exits();game.characters[game.active].position.set(p.x,0,p.z)})()");
    await adv(1);
  };
  const boardAndDrive = async () => {
    await walkUpToCar();
    await press("#prompt");
    const road = roadside("E", "F", 0.12);
    await ev(`Object.assign(game.cars[0].state,{x:${road.x},z:${road.z},heading:${road.heading},speed:0,steer:0});
      game.view.yaw=${road.heading}+Math.PI`);
    await adv(2);
  };

  await ev("game.traffic.cars.length=0");
  await ok("指で操作する画面では、始めの距離が5.8", `game.view.distance===5.8&&${placed("5.8")}`);
  await ev(`game.characters[0].position.set(${door.x},0,${door.z})`);
  await adv(2);
  await shot("1walk");
  await boardAndDrive();
  await ok("運転中は、始めの距離の1.5倍まで離れる", `game.driving===0&&${placed("5.8*1.5")}`);
  await shot("2drive");
  await press("#prompt");
  await adv(2);

  const y = H * 0.5;
  await touch("touchStart", [[4, W * 0.6, y], [5, W * 0.8, y]]);
  await touch("touchMove", [[4, W * 0.62, y], [5, W * 0.78, y]]);
  await touch("touchEnd", []);
  await adv(0.1);
  await ok("2本指を近づけると、離れる", "game.view.distance>6.5&&game.view.distance<9");
  await ev("window.pinched=game.view.distance");
  const kept = "game.view.distance===pinched";

  await boardAndDrive();
  await ok("車に乗っても、指で変えた距離が保たれる", `game.driving===0&&${kept}&&${placed("pinched*1.5")}`);
  await press("#prompt");
  await adv(2);
  await ok("車を降りても、指で変えた距離が保たれる", `game.driving===-1&&${kept}&&${placed("pinched")}`);
  await press("#who-button");
  await press("#who-list button", 1);
  await adv(2);
  await ok("キャラを交代しても、指で変えた距離が保たれる", `game.active===1&&${kept}&&${placed("pinched")}`);
  await ev(`game.characters[1].position.set(${SHOP.x},0,${SHOP.z})`);
  await adv(1);
  await press("#prompt");
  await adv(2);
  await ok("お店に入ると、買い物用の近い距離で映る", `!document.getElementById('shop').hidden&&${kept}&&${placed("3.4")}`);
  await shot("3shop");
  await press("#shop-close");
  await wait(300);
  await adv(2);
  await ok("お店を出ても、指で変えた距離が保たれる", `document.getElementById('shop').hidden&&${kept}&&${placed("pinched")}`);
}
