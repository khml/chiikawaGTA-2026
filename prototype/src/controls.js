// キーボードとマウスの操作。画面に触れる操作は touch.js にある。
import * as THREE from "three";
import { talentOf } from "./talents.ts";
import { onPress } from "./touch.js";

const KEYS = {
  KeyW: "forward", ArrowUp: "forward",
  KeyS: "back", ArrowDown: "back",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  ShiftLeft: "run", ShiftRight: "run",
  Space: "brake",
  KeyQ: "turnLeft", KeyR: "turnRight",
};

export function createInput(canvas, view, onJump, onSelect, onUse, onGather, onCancel, onRepair, onDecorate, onPhoto) {
  const held = {};
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // ボタンにフォーカスがある間は、Spaceをボタン操作として使えるようにする
    if (event.code === "Space" && /** @type {Element} */ (event.target).closest?.("#shop, #decor, #album, #ramen")) return;
    if (KEYS[event.code]) held[KEYS[event.code]] = true;
    // 長押しと、もう一度押したのを、使う側で見分けられるようにする
    if (event.code === "Space") onJump(event.repeat);
    else if (KEYS[event.code]) {}
    // 押し続けで、乗った直後に降りてしまうのを防ぐ
    else if (event.code === "KeyE") event.repeat || onUse();
    else if (event.code === "KeyF") event.repeat || onGather();
    else if (event.code === "KeyC") event.repeat || onRepair();
    else if (event.code === "KeyG") event.repeat || onDecorate();
    else if (event.code === "KeyP") event.repeat || onPhoto();
    else if (event.code === "Escape") onCancel();
    else if (/^Digit[1-4]$/.test(event.code)) onSelect(Number(event.code.at(-1)) - 1);
    else return;
    event.preventDefault();
  });
  addEventListener("keyup", (event) => {
    if (KEYS[event.code]) held[KEYS[event.code]] = false;
  });
  // 別ウィンドウへ移るとkeyupが届かず、歩き続けてしまう
  addEventListener("blur", () => Object.keys(held).forEach((key) => (held[key] = false)));

  const zoom = (ratio) => (view.distance = THREE.MathUtils.clamp(view.distance * ratio, 1.8, 9));
  const pointers = new Map();
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener("pointermove", (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = pointers.size === 2 && spread();
    // movementX は、タッチ操作だとブラウザによって単位が違ったり0だったりする
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    Object.assign(last, { x: event.clientX, y: event.clientY });
    view.sinceDrag = 0;
    if (before) return zoom(before / Math.max(1, spread()));
    view.yaw -= dx * 0.006;
    view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.005, 0.05, 1.3);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom(Math.exp(event.deltaY * 0.001));
  }, { passive: false });
  return held;
}

export function createSelector(cast, onSelect) {
  const buttons = cast.map(({ name }, index) => {
    const button = document.createElement("button");
    const key = document.createElement("span");
    key.className = "key";
    key.textContent = `${index + 1} `;
    button.append(key, name);
    button.dataset.talent = talentOf(name).label;
    onPress(button, () => onSelect(index));
    return button;
  });
  document.getElementById("characters").append(...buttons);
  return (active) => buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === active));
}
