// 画面に触れて操作するための部品。左手でスティック、右手でボタンと視点。
const STICK_RADIUS = 52;
const DEAD_ZONE = 0.18;
const CLICK_AFTER_TOUCH_MS = 700;
export const RUN_TILT = 0.8;
// 真横から30度より下なら後退。境目を真横に置くと、ハンドルを切っただけの指のずれでブレーキがかかる
const BACK_SLOPE = 0.5;

/** 指のずれを、長さ1以下の傾きに変える。y は下が正。 */
export function stickVector(dx, dy, radius = STICK_RADIUS) {
  const length = Math.hypot(dx, dy) / radius;
  // 触れただけで動き出すのを防ぐ
  if (length < DEAD_ZONE) return { x: 0, y: 0 };
  const scale = 1 / (radius * Math.max(1, length));
  return { x: dx * scale, y: dy * scale };
}

/** 押した瞬間に反応するボタン。click は、ほかの指が画面に触れている間は届かないことがある。 */
export function onPress(button, action) {
  let touchedAt = -Infinity;
  button.addEventListener("touchstart", (event) => {
    // スティックを動かしている間のタッチは取り消せないが、無視すると走りながらジャンプできない
    if (event.cancelable) event.preventDefault();
    touchedAt = event.timeStamp;
    action();
  }, { passive: false });
  button.addEventListener("click", (event) => {
    // 取り消せなかったタッチのあとに届く click で、二重に反応するのを防ぐ
    if (event.timeStamp - touchedAt < CLICK_AFTER_TOUCH_MS) return;
    action();
    // フォーカスが残ると、Spaceでジャンプせずボタンが押される
    button.blur();
  });
}

/**
 * 押している指を覚える。ボタンが途中で消えても離したことが分かるよう、離すのは window で待つ。
 * @param {HTMLElement} element
 * @param {{ onDown: (event: PointerEvent) => void, onMove?: (event: PointerEvent) => void, onUp: () => void }} handlers
 */
function trackPointer(element, { onDown, onMove, onUp }) {
  let id = null;
  const end = () => {
    if (id === null) return;
    id = null;
    onUp();
  };
  element.addEventListener("pointerdown", (event) => {
    if (id !== null) return;
    id = event.pointerId;
    onDown(event);
  });
  addEventListener("pointermove", (/** @type {PointerEvent} */ event) => event.pointerId === id && onMove?.(event));
  for (const type of ["pointerup", "pointercancel"]) {
    addEventListener(type, (/** @type {PointerEvent} */ event) => event.pointerId === id && end());
  }
  // 着信などで画面を離れると、指を離したことが届かない
  addEventListener("blur", end);
  document.addEventListener("visibilitychange", () => document.hidden && end());
}

const byId = (id) => document.getElementById(id);

export function setTouchMode(on) {
  document.body.classList.toggle("touch", on);
}
export const isTouchMode = () => document.body.classList.contains("touch");
export const startsWithTouch = () => matchMedia("(pointer: coarse)").matches;

/** held に stick（傾き）と、押している間だけ真になる gas / pedal / turnLeft / turnRight を書き込む。 */
export function createTouchControls(held, onJump) {
  setTouchMode(startsWithTouch());
  // タッチ画面とキーボードの両方がある機器では、使っている方に合わせる
  addEventListener("pointerdown", (event) => event.pointerType === "touch" && setTouchMode(true), true);
  addEventListener("keydown", () => setTouchMode(false));

  const zone = byId("stick-zone");
  const base = byId("stick");
  const knob = byId("knob");
  // 任せておくと、指を離した直後の0.3秒ほど、ブラウザが次のタップをスクロールを止める操作とみなして捨てる
  zone.addEventListener("touchstart", (event) => event.cancelable && event.preventDefault(), { passive: false });
  let origin;
  const move = ({ clientX, clientY }) => {
    held.stick = stickVector(clientX - origin.x, clientY - origin.y);
    knob.style.transform = `translate(${held.stick.x * STICK_RADIUS}px, ${held.stick.y * STICK_RADIUS}px)`;
    base.classList.toggle("run", Math.hypot(held.stick.x, held.stick.y) >= RUN_TILT);
  };
  trackPointer(zone, {
    onDown(event) {
      // 指を置いた場所を中心にすると、手元を見ずに操作できる
      const box = zone.getBoundingClientRect();
      origin = { x: event.clientX, y: event.clientY };
      Object.assign(base.style, { left: `${origin.x - box.left}px`, top: `${origin.y - box.top}px` });
      base.classList.add("held");
      move(event);
    },
    onMove: move,
    onUp() {
      held.stick = null;
      knob.style.transform = base.style.left = base.style.top = "";
      base.classList.remove("held", "run");
    },
  });

  for (const [id, name] of [["gas", "gas"], ["pedal", "pedal"], ["turn-left", "turnLeft"], ["turn-right", "turnRight"]]) {
    const button = byId(id);
    trackPointer(button, {
      onDown() { held[name] = true; button.classList.add("held"); },
      onUp() { held[name] = false; button.classList.remove("held"); },
    });
  }
  const jump = byId("jump");
  // 飛んでいる間は、押し続けると上がる
  trackPointer(jump, { onDown: () => (held.jump = true), onUp: () => (held.jump = false) });
  onPress(jump, () => onJump(false));
  // 長押しで出るメニューや、2本指での画面の拡大が操作の邪魔になる
  addEventListener("contextmenu", (event) => isTouchMode() && event.preventDefault());
  document.addEventListener("gesturestart", (event) => event.preventDefault());
}

/**
 * 運転中の入力。片手でも運転できるよう、スティックだけで前進、減速、後退、ハンドルを兼ねる。
 * ボタンを押している間は、両手の操作を邪魔しないよう、スティックをハンドルだけに使う。
 */
export function drivingInput(held) {
  const { x, y } = held.stick ?? { x: 0, y: 0 };
  const tilt = held.gas || held.pedal ? 0 : Math.hypot(x, y);
  const back = tilt > 0 && y / tilt > BACK_SLOPE;
  return {
    ...held,
    forward: held.forward || held.gas || (tilt > 0 && !back),
    back: held.back || held.pedal || back,
    steer: held.stick ? -x : undefined,
  };
}
