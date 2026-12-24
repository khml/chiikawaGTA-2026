// 起きたことを音にし、「音を消す」のボタンを受け持つ。
import { listenButtons } from "../audio.ts";
import { heardAt } from "../sounds.ts";
import { onPress } from "../touch.js";
import { MAX_SPEED } from "../vehicle.ts";
import { onKey } from "./keys.ts";

/**
 * @param {{
 *   audio: ReturnType<typeof import("../audio.ts").createAudio>, listener: import("../sounds.ts").Listener, crew: import("./crew.js").Crew,
 *   around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens, lending: import("../borrow.ts").Lending,
 *   view: import("./build.js").View, wallet: any, addItem: (action: () => void) => HTMLElement, takeNews: () => object,
 * }} parts
 */
export function createSound({ audio, listener, crew, around, screens, lending, view, wallet, addItem, takeNews }) {
  const talkers = around.views.flatMap(({ villagers }) => villagers.list);
  // 指を置いただけでは操作と認めないブラウザがある。認められる前に始めると警告が出るので、離したときにも試す
  const startSound = () => navigator.userActivation?.hasBeenActive !== false && audio.start();
  for (const type of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(type, startSound, true);
  document.addEventListener("visibilitychange", audio.showHidden);
  listenButtons(() => listener.emit("tap"));

  const button = document.getElementById("sound");
  const item = addItem(toggle);
  function show() {
    // 押すとどうなるかを書く
    const to = audio.on ? "音を消す" : "音を鳴らす";
    item.textContent = to;
    button.textContent = audio.on ? "消音" : "鳴らす";
    button.setAttribute("aria-label", `${to}（M）`);
    button.title = `${to}（M）`;
  }
  function toggle() {
    audio.toggle();
    show();
  }
  show();
  onPress(button, toggle);
  onKey("KeyM", () => screens.decor.open || toggle());

  return function hear(dt) {
    const { leader, driving } = crew;
    const { position, speed, depth } = leader;
    const sounds = listener.update(dt, {
      // 舞台の床の高さを、跳んだと数えない
      who: crew.active, position: screens.concert.active ? { x: position.x, y: 0, z: position.z } : position, speed: leader.flying ? 0 : speed, wet: depth > 0, driving: Boolean(driving), indoors: screens.indoors.active, money: wallet.money,
      // 車を貸して待つ住人は、借りている間だけいる
      talkers: lending.loan ? [...talkers, lending.loan.resident] : talkers, ...takeNews(),
    });
    for (const { name, at, strength } of sounds) {
      const { volume, pan } = heardAt(at, position, view.yaw);
      audio.play(name, { volume: volume * strength, pan });
    }
    audio.engine(driving ? Math.abs(driving.state.speed) / MAX_SPEED : null, driving?.damage.stage > 0);
  };
}
