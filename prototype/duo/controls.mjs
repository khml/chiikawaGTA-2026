const keys = new Map([
  ["ArrowLeft", "left"], ["KeyA", "left"], ["ArrowRight", "right"], ["KeyD", "right"],
  ["ArrowDown", "brake"], ["KeyS", "brake"], ["Space", "drift"],
]);

export function bindControls(active, send) {
  const held = new Map();
  const buttons = document.querySelectorAll("[data-control]");
  function update() {
    const down = new Set(held.values());
    for (const button of buttons) button.classList.toggle("pressed", down.has(button.dataset.control));
    if (active()) send({
      type: "input", steer: Number(down.has("left")) - Number(down.has("right")),
      brake: down.has("brake"), drift: down.has("drift"),
    });
  }
  function clear() {
    held.clear();
    update();
  }
  window.addEventListener("keydown", (event) => {
    if (!active() || !keys.has(event.code) || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    if (event.repeat) return;
    held.set(event.code, keys.get(event.code));
    update();
  });
  window.addEventListener("keyup", (event) => {
    if (held.delete(event.code)) update();
  });
  for (const button of buttons) {
    button.onpointerdown = (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      held.set(event.pointerId, button.dataset.control);
      update();
    };
    button.onlostpointercapture = (event) => {
      if (held.delete(event.pointerId)) update();
    };
    button.oncontextmenu = (event) => event.preventDefault();
  }
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", clear);
  setInterval(() => { if (active()) update(); }, 150);
  return clear;
}
