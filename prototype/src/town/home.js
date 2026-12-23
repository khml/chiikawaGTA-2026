// 部屋の中と、もようがえ。
import * as THREE from "three";
import { DecorPanel } from "../decor-panel.js";
import { openDrawer } from "../drawer.ts";
import { createIndoors } from "../indoors.js";
import { turnToward } from "../movement.ts";
import { RoomDecor } from "../room-decor.ts";
import { openStorage } from "../shop.ts";
import { onPress } from "../touch.js";

/**
 * @param {{
 *   town: Pick<import("./build.js").BuiltTown, "areas" | "characters" | "camera" | "scene" | "bounds">,
 *   screens: import("./screens.js").Screens, features: import("../features.ts").Features, around: import("./surroundings.js").Surroundings,
 *   crew: import("./crew.js").Crew, view: import("./build.js").View, shop: import("../shop.ts").Shop, album: import("../photos.ts").Album,
 * }} parts
 */
export function createHome({ town, screens, features, around, crew, view, shop, album }) {
  const { areas, characters, camera, scene, bounds } = town;
  const roomDecor = new RoomDecor(shop, openDrawer(openStorage(), "rooms"));
  const indoors = createIndoors({
    areas, characters, camera, view, town: scene, obstacles: () => around.obstacles(), bounds,
    decorOf: (id) => roomDecor.of(id), photos: () => album.onWalls(),
    roomFor: (room) => features.get("works")?.roomFor(room) ?? room,
  });
  screens.indoors = indoors;
  const redecorate = () => indoors.decorate();

  let lookAt = null;
  const gaze = { x: 0, z: 0, share: 0 };
  const panel = new DecorPanel(shop, album, {
    decor: roomDecor,
    roomId: () => indoors.room.id,
    spots: () => indoors.room.decorSpots,
    onChange: redecorate,
    onLook({ id }) {
      const spot = indoors.spotAt(id);
      const { x, z } = crew.leader.position;
      lookAt = spot.fits === "rug" ? { yaw: view.yaw, pitch: 0.7 } : { yaw: Math.atan2(x - spot.x, z - spot.z), pitch: 0.3 };
      Object.assign(gaze, { x: spot.x, z: spot.z });
      view.sinceDrag = 1;
    },
    onClose: () => panel.hide(),
  });
  screens.decor = panel;

  /** 選んだ場所へ視点を向ける。途中で利用者が視点を動かしたら、そちらを優先する。 */
  function lookAtSpot(dt) {
    if (!panel.open || view.sinceDrag === 0) lookAt = null;
    // 縦持ちでは画面の下半分が隠れるので、キャラを中心に映すと、奥の場所が上に切れる
    gaze.share = THREE.MathUtils.damp(gaze.share, lookAt ? 0.6 : 0, 5, dt);
    if (!lookAt) return;
    view.yaw = turnToward(view.yaw, lookAt.yaw, dt * 4);
    view.pitch = THREE.MathUtils.damp(view.pitch, lookAt.pitch, 5, dt);
  }

  function decorate() {
    if (screens.photo.open || features.open) return;
    if (panel.open) panel.hide();
    else if (indoors.decorable) panel.show();
  }
  onPress(document.getElementById("decorate"), decorate);

  return { redecorate, decorate, lookAtSpot, gaze };
}
