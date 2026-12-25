// 画面の部品に、いまの様子を写す。行動ボタン、ジャンプ、速さ、食べ物の効き目。
import { isTouchMode, onPress } from "../touch.js";

const byId = (id) => document.getElementById(id);
// 文字は、毎秒10回写せば遅れを感じない。1刻みごとに写すと、町の計算の1割を占める
const SHOW_SECONDS = 0.1;

/**
 * @param {{
 *   crew: import("./crew.js").Crew, screens: import("./screens.ts").Screens, flight: import("../flying.ts").Flight,
 *   shop: import("../shop.ts").Shop, repair: ReturnType<typeof import("../repair.js").createRepair>,
 *   actions: ReturnType<typeof import("./actions.js").createActions>, features: import("../features.ts").Features,
 * }} parts
 * @returns {import("../features.ts").Feature}
 */
export function createStatus({ crew, screens, flight, shop, repair, actions, features }) {
  const prompt = byId("prompt");
  const help = byId("help");
  const snack = byId("snack");
  const decorate = byId("decorate");
  const flightLine = byId("flight");
  const jumpButtons = [byId("jump"), byId("space-does")];
  onPress(prompt, actions.use);

  function show() {
    const { indoors } = screens;
    const { driving } = crew;
    const touching = isTouchMode();
    const withKey = (label) => (touching ? label : `E：${label}`);
    decorate.hidden = !indoors.decorable || screens.decor.open;
    const does = actions.jumpAction()?.label ?? (flight.flyer ? "上がる" : "ジャンプ");
    if (jumpButtons[0].textContent !== does) jumpButtons.forEach((o) => (o.textContent = does));
    decorate.firstElementChild.textContent = touching ? "もようがえ" : "G：もようがえ";
    byId("map").style.visibility = indoors.active ? "hidden" : "";
    byId("mission").style.visibility = indoors.active ? "hidden" : "";
    document.body.classList.toggle("indoors", indoors.active);
    repair.show();
    flightLine.hidden = !flight.label;
    flightLine.textContent = flight.label;
    if (indoors.active) {
      const label = actions.labelIndoors();
      prompt.hidden = screens.shop.open || screens.decor.open || !label;
      prompt.textContent = withKey(label);
      return;
    }
    const { label, works } = actions.labelOutdoors();
    prompt.hidden = screens.shop.open || screens.concert.active || Boolean(flight.flyer) || !works;
    prompt.textContent = withKey(label);
    snack.hidden = shop.effect.left === 0;
    snack.textContent = `${shop.effect.label} 残り${Math.ceil(shop.effect.left)}秒`;
    byId("speed").hidden = !driving;
    if (driving) byId("speed-value").textContent = `${Math.round(Math.abs(driving.state.speed) * 3.6)} km/h`;
    document.body.dataset.mode = help.dataset.mode = driving ? "car" : "foot";
  }

  return {
    id: "status",
    every: SHOW_SECONDS,
    step() {
      // 町ごと止めて読む画面の間は、下に残る文字も止めておく
      if (!features.open && !screens.notice.open) show();
    },
  };
}
