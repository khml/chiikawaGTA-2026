// タッチ画面の操作の案内。初めての操作のときに短く出し、「☰」から見直せる。
import { drivingInput, isTouchMode, onPress } from "./touch.js";

export const TIP_SECONDS = 10;
/** なぞったとみなす指の移動。触れただけの揺れで、案内が消えないようにする。 */
const DRAG_PIXELS = 24;

export const TIPS = {
  foot: { walk: "左のスティックで歩く。大きく倒すと走る", look: "画面をなぞると視点が回る", zoom: "2本指で近づける" },
  car: { forward: "スティックを倒した方へ進む", back: "下でブレーキとバック" },
};

/**
 * 出す案内の進み方。同じ案内は1回の遊びで1度だけ出し、操作した項目から消す。
 * 残り時間は場面ごとに持ち、途中で乗り降りしても、戻れば続きを出す。
 */
export class Tips {
  constructor() {
    this.modes = {};
  }

  /** mode は "foot" か "car"。返すのは、いま出す項目の名前。 */
  update(dt, mode, done) {
    const tip = (this.modes[mode] ??= { seconds: TIP_SECONDS, items: Object.keys(TIPS[mode]) });
    tip.seconds -= dt;
    tip.items = tip.seconds > 0 ? tip.items.filter((item) => !done.has(item)) : [];
    return tip.items;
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
export function createGuide(canvas, addItem, trailing) {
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
  // 「☰」は、背の低い画面で項目がちょうど収まっている。1つでも足すと右のボタンに重なるので、ここに置く
  const camera = document.createElement("button");
  const describe = () => (camera.textContent = `歩くと視点が付いてくる：${trailing.on ? "入" : "切"}`);
  onPress(camera, () => {
    trailing.toggle();
    describe();
  });
  describe();
  all.append(camera);
  // 見直しは依頼の1行の場所に重ねるので、開いている間は1行を隠す
  const review = (open) => {
    all.hidden = !open;
    document.body.classList.toggle("reviewing", open);
  };
  addItem(() => review(true)).textContent = "操作の説明";
  addEventListener("pointerdown", (event) => event.target === camera || review(false), true);

  let shown = "";
  return {
    update(dt, held, driving) {
      // 隠している間の操作も「した」に数えるので、先に拾う
      if (held.stick && Math.hypot(held.stick.x, held.stick.y) > 0) {
        // 運転中のスティックは、歩き方を試したことにしない
        if (!driving) done.add("walk");
        else if (!drivingInput(held).back) done.add("forward");
      }
      if (driving) {
        if (held.gas) done.add("forward");
        if (drivingInput(held).back) done.add("back");
      }
      // 知らせ、開いた一覧やメニュー、依頼の文、見直しと重なる間は隠し、10秒にも数えない
      const covering = ["toast", "mission-detail", "who-list", "menu", "guide-all", "decor"].some((id) => !byId(id).hidden);
      if (!isTouchMode() || covering) return void (card.hidden = true);
      const mode = driving ? "car" : "foot";
      const items = tips.update(dt, mode, done);
      card.hidden = !items.length;
      // 毎フレーム作り直すと、読み上げが繰り返される
      if (shown !== items.join()) {
        shown = items.join();
        card.replaceChildren(...items.map((item) => line(TIPS[mode][item])));
      }
    },
  };
}
