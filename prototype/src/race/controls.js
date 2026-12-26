// 操作。アクセルは自動なので、ハンドル、ドリフト、アイテムの3つだけを扱う。

const RADIUS = 60;

/** driving が偽の間は、キーを画面のボタンに任せる。 */
export function createControls(driving) {
  const root = document.getElementById("ui");
  const keys = new Set();
  let stick = null;
  let drift = null;
  let item = false;
  addEventListener("keydown", (event) => {
    keys.add(event.code);
    if (event.code === "KeyE" || event.code === "KeyZ" || event.code === "Enter") item ||= !event.repeat;
    if (driving() && (event.code.startsWith("Arrow") || event.code === "Space")) event.preventDefault();
  });
  addEventListener("keyup", (event) => keys.delete(event.code));
  addEventListener("blur", () => keys.clear());

  const pad = /** @type {HTMLElement} */ (root.querySelector("#steer"));
  const knob = /** @type {HTMLElement} */ (root.querySelector("#knob"));
  const move = (x) => {
    stick.value = Math.max(-1, Math.min(1, (x - stick.x) / RADIUS));
    knob.style.transform = `translateX(${stick.value * RADIUS}px)`;
  };
  pad.addEventListener("pointerdown", (event) => {
    pad.setPointerCapture(event.pointerId);
    const { left, width } = pad.getBoundingClientRect();
    stick = { id: event.pointerId, x: left + width / 2, value: 0 };
    move(event.clientX);
  });
  pad.addEventListener("pointermove", (event) => stick?.id === event.pointerId && move(event.clientX));
  for (const type of /** @type {const} */ (["pointerup", "pointercancel"])) {
    pad.addEventListener(type, (event) => {
      if (stick?.id !== event.pointerId) return;
      stick = null;
      knob.style.transform = "";
    });
  }
  const button = /** @type {HTMLElement} */ (root.querySelector("#drift"));
  button.addEventListener("pointerdown", (event) => {
    button.setPointerCapture(event.pointerId);
    drift = event.pointerId;
  });
  for (const type of /** @type {const} */ (["pointerup", "pointercancel"])) button.addEventListener(type, (event) => {
    if (drift === event.pointerId) drift = null;
  });
  root.querySelector("#item").addEventListener("pointerdown", () => (item = true));

  const held = (...codes) => codes.some((code) => keys.has(code));
  return {
    clear() {
      keys.clear();
      stick = null;
      knob.style.transform = "";
      drift = null;
      item = false;
    },
    read() {
      const pressed = item;
      item = false;
      // 画面では右へ倒すと右へ曲がる。走りの steer は左が正
      const turn = (held("ArrowLeft", "KeyA") ? 1 : 0) - (held("ArrowRight", "KeyD") ? 1 : 0);
      return {
        steer: turn || -(stick?.value ?? 0),
        drift: drift !== null || held("Space", "ShiftLeft", "ShiftRight"),
        brake: held("ArrowDown", "KeyS"),
        item: pressed,
      };
    },
  };
}
