// 昼と夜。時計を進めて町の明るさに写し、切り替えのボタンを受け持つ。
import { setLamps } from "../props/night.js";
import { groundAt } from "../terrain.ts";
import { onPress } from "../touch.js";
import { onKey } from "./keys.js";

/**
 * @param {{
 *   town: Pick<import("./build.js").BuiltTown, "daylight" | "sun" | "sky" | "views" | "characters">,
 *   clock: import("../daytime.ts").DayClock, boards: import("../missions.ts").MissionBoard[], drawing: ReturnType<typeof import("../drawing.js").createDrawing>,
 *   hud: import("../hud.js").MissionHud, touchMenu: ReturnType<typeof import("../touch-menu.js").createTouchMenu>, screens: import("./screens.js").Screens,
 * }} parts
 */
export function createDaylight({ town, clock, boards, drawing, hud, touchMenu, screens }) {
  const { daylight, sun, sky, views, characters } = town;
  const button = document.getElementById("daynight");
  onPress(button, () => clock.toggle());
  onKey("KeyN", () => screens.decor.open || clock.toggle());

  function showButton() {
    // 押すとどうなるかを書く
    const to = clock.night < 0.5 ? "よる" : "ひる";
    if (button.textContent !== to) {
      button.textContent = to;
      touchMenu.showNightToggle(to);
      button.setAttribute("aria-label", `${to}にする（N）`);
      button.title = `${to}にする（N）`;
    }
  }
  function advance(dt) {
    const event = clock.update(dt);
    if (event) hud.notice(event);
  }

  return {
    showButton,
    /** 町の明るさは変えずに、時計だけを進める。部屋の中で使う。 */
    advance,
    /** 夜のままにする遊びの間は、切り替えのボタンも隠す。 */
    hold(held) {
      clock.holdNight(held);
      button.hidden = clock.held;
      touchMenu.holdNight(clock.held);
    },
    step(dt, focus) {
      advance(dt);
      const amount = clock.night;
      boards.forEach((b) => b.setNight(amount >= 0.5));
      const offset = daylight(amount);
      // 影を作る範囲は狭いので、高い所でも足元を中心にする
      const ground = groundAt(focus.x, focus.z);
      sun.target.position.set(focus.x, ground, focus.z);
      sun.position.copy(sun.target.position).add(offset);
      sky.position.set(focus.x, ground, focus.z);
      sky.userData.night(amount);
      setLamps(amount);
      drawing.setNight(amount);
      views.forEach((v) => v.setNight(amount));
      characters.forEach((c) => c.setNight(amount));
      showButton();
    },
  };
}
