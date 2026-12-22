// タッチ画面の操作の案内。初めての操作のときに短く出し、「☰」から見直せる。
import { drivingInput, isTouchMode } from "./touch.js";

export const TIP_SECONDS = 10;
/** なぞったとみなす指の移動。触れただけの揺れで、案内が消えないようにする。 */
const DRAG_PIXELS = 24;

export const TIPS = {
  foot: { walk: "左のスティックで歩く", look: "画面をなぞると視点が回る", zoom: "2本指で近づける" },
  car: { forward: "スティックを倒した方へ進む", back: "下でブレーキとバック" },
};

/** 出す案内の進み方。同じ案内は1回の遊びで1度だけ出し、操作した項目から消す。 */
export class Tips {
  constructor() {
    this.used = new Set();
    this.mode = null;
    this.left = [];
  }

  /** mode は "foot" か "car"。返すのは、いま出す項目の名前。 */
  update(dt, mode, done) {
    if (mode !== this.mode) {
      this.mode = mode;
      this.left = this.used.has(mode) ? [] : Object.keys(TIPS[mode]);
      this.seconds = TIP_SECONDS;
      this.used.add(mode);
    }
    this.seconds -= dt;
    this.left = this.seconds > 0 ? this.left.filter((item) => !done.has(item)) : [];
    return this.left;
  }
}

const byId = (id) => document.getElementById(id);

/** 視点を回した、近づけた、を指の動きから拾う。done に項目の名前を足す。 */
function watchFingers(canvas, done) {
  const starts = new Map();
  canvas.addEventListener("pointerdown", ({ pointerId, clientX, clientY }) => starts.set(pointerId, [clientX, clientY]));
  canvas.addEventListener("pointermove", ({ pointerId, clientX, clientY }) => {
    const from = starts.get(pointerId);
    if (from && Math.hypot(clientX - from[0], clientY - from[1]) > DRAG_PIXELS) done.add(starts.size > 1 ? "zoom" : "look");
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, ({ pointerId }) => starts.delete(pointerId));
  }
}

/** addItem は「☰」に項目を足す関数。返す update を毎フレーム呼ぶ。 */
export function createGuide(canvas, addItem) {
  const card = byId("guide");
  const all = byId("guide-all");
  const tips = new Tips();
  const done = new Set();
  watchFingers(canvas, done);
  const line = (text) => Object.assign(document.createElement("span"), { textContent: text });
  for (const [mode, heading] of [["foot", "歩き"], ["car", "運転"]]) {
    const group = document.createElement("p");
    group.append(Object.assign(document.createElement("b"), { textContent: heading }), ...Object.values(TIPS[mode]).map(line));
    all.append(group);
  }
  // 見直しは依頼の1行の場所に重ねるので、開いている間は1行を隠す
  const review = (open) => {
    all.hidden = !open;
    document.body.classList.toggle("reviewing", open);
  };
  addItem(() => review(true)).textContent = "操作の説明";
  addEventListener("pointerdown", () => review(false), true);

  let shown = "";
  return {
    update(dt, held, driving) {
      // 知らせと重なる間は隠し、10秒にも数えない
      if (!isTouchMode() || !byId("toast").hidden) return void (card.hidden = true);
      if (held.stick && Math.hypot(held.stick.x, held.stick.y) > 0) {
        done.add("walk");
        if (driving && !drivingInput(held).back) done.add("forward");
      }
      if (driving) {
        if (held.gas) done.add("forward");
        if (drivingInput(held).back) done.add("back");
      }
      const mode = driving ? "car" : "foot";
      const items = tips.update(dt, mode, done);
      card.hidden = !items.length || !all.hidden;
      // 毎フレーム作り直すと、読み上げが繰り返される
      if (shown !== items.join()) {
        shown = items.join();
        card.replaceChildren(...items.map((item) => line(TIPS[mode][item])));
      }
    },
  };
}
