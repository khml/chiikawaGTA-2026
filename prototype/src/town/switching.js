// 操作するキャラの交代と、仲間を呼ぶ、解散する操作。
import { CAST } from "../cast.js";
import { createSelector } from "../controls.js";
import { FOLLOW_LOST } from "../follow.js";
import { onPress } from "../touch.js";
import { createTouchMenu } from "../touch-menu.js";

// これより遠いキャラへ交代するときは、カメラを滑らせずに切り替える
const CAMERA_CUT_DISTANCE = 5;

/**
 * 「☰」は交代と呼び出しのボタンを持つので、ここで作って返す。
 * @param {{
 *   crew: import("./crew.js").Crew, screens: import("./screens.js").Screens, features: import("../features.ts").Features,
 *   flight: import("../flying.ts").Flight, view: import("./build.js").View, hud: import("../hud.js").MissionHud,
 *   faces: any[], toggleNight: () => void,
 * }} parts
 */
export function createSwitching({ crew, screens, features, flight, view, hud, faces, toggleNight }) {
  const { characters, strolls } = crew;
  const showActive = createSelector(CAST, select);
  const touchMenu = createTouchMenu(CAST, faces, { select, gather: toggleTogether, toggleNight });

  function select(index) {
    if (screens.ramen?.open) return screens.ramen.press(index);
    if (screens.notice.open || features.open || features.busy) return;
    if (screens.decor?.open || screens.photo?.open) return;
    const { driving } = crew;
    // 車に乗っていないキャラへ交代したら、車が無人で走り続けないよう全員降ろす
    if (driving && !characters[index].riding) {
      driving.state.speed = 0;
      // 止まる前に降ろすと、走行中の知らせを出す機会がない
      if (driving.damage.wrecked) hud.announce({ type: "wrecked" });
      crew.getOff();
    }
    if (crew.leader.position.distanceTo(characters[index].position) > CAMERA_CUT_DISTANCE) view.target = null;
    strolls[crew.active].stop();
    if (flight.flyer && flight.flyer !== characters[index]) flight.drop(crew.flightWorld());
    if (screens.indoors?.active) screens.indoors.invite([characters[index]]);
    crew.active = index;
    showActive(index);
    touchMenu.showActive(index);
    if (screens.shop.open) screens.shop.show(index, CAST[index].name);
  }
  select(0);

  const gather = document.getElementById("gather");
  function showGather() {
    const key = document.createElement("span");
    key.className = "key";
    key.textContent = "（F）";
    gather.replaceChildren(crew.together ? "解散する" : "みんなを呼ぶ", key);
    touchMenu.showTogether(crew.together);
  }
  function toggleTogether() {
    if (screens.shop.open || screens.decor.open || screens.ramen.open || screens.photo.open || screens.notice.open || features.open) return;
    crew.together = !crew.together;
    strolls.forEach((stroll) => stroll.stop());
    characters.forEach((c) => (c.following = false));
    const { driving, together } = crew;
    if (together && driving) {
      const [door] = driving.exits();
      const waiting = characters.filter((c) => !c.riding);
      // 町の反対側から飛んでこないよう、車のそばから乗せる
      waiting.filter((c) => driving.distanceTo(c.position) > FOLLOW_LOST).forEach((c) => c.position.set(door.x, 0, door.z));
      waiting.forEach((c) => c.startRiding());
      crew.riders = characters;
    }
    if (together && screens.indoors.active) screens.indoors.invite(characters);
    showGather();
    hud.announce({ type: together ? "together" : "free" });
  }
  showGather();
  onPress(gather, toggleTogether);

  return { select, toggleTogether, touchMenu };
}
