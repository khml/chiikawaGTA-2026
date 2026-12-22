import { popup } from "./touch-menu.js";

const byId = (id) => document.getElementById(id);
const TOAST_SECONDS = 3;

const ANNOUNCEMENTS = {
  started: (e) => `「${e.title}」スタート！`,
  stage: () => "受け取った！ 次は届け先へ",
  progress: (e) => e.text ?? `あと${e.left}つ！`,
  completed: (e) => `「${e.title}」成功！ +${e.earned}円`,
  together: () => "みんな集まれ！ いっしょに行こう",
  arrived: (e) => `${e.name}に着いたよ`,
  nightfall: () => "夜になったよ",
  daybreak: () => "朝になったよ",
  free: () => "自由行動！ みんな好きに歩くよ",
  wrecked: () => "車がこわれた！",
  failed: () => "時間切れ… 黄色い光に入り直すと再挑戦できるよ",
};

export class MissionHud {
  constructor() {
    this.toastLeft = 0;
    popup(byId("mission-line"), byId("mission-detail"));
  }

  announce(event) {
    byId("toast").textContent = ANNOUNCEMENTS[event.type](event);
    byId("toast").dataset.type = event.type;
    this.toastLeft = TOAST_SECONDS;
  }

  /** 決まった種類に当てはまらない、その場だけの知らせ。 */
  say(text) {
    byId("toast").textContent = text;
    byId("toast").dataset.type = "say";
    this.toastLeft = TOAST_SECONDS;
  }

  /** 急がない知らせ。出ている案内を上書きせず、消えてから出す。 */
  notice(type) {
    this.waiting = type;
  }

  /** 知らせの表示時間だけを進める。依頼を止めている間に使う。 */
  tick(dt) {
    this.toastLeft -= dt;
    const shown = byId("toast").dataset.type;
    if (this.waiting && (this.toastLeft <= 0 || shown === "nightfall" || shown === "daybreak")) {
      this.announce({ type: this.waiting });
      this.waiting = null;
    }
    byId("toast").hidden = this.toastLeft <= 0;
  }

  update(dt, board, player) {
    this.tick(dt);

    const targets = board.targets.filter((t) => !t.hidden);
    const distance = Math.min(...targets.map((t) => Math.hypot(t.x - player.x, t.z - player.z)));
    const title = board.active ? board.mission.title : `次の依頼：${board.mission.title}`;
    const far = targets.length ? Math.round(distance) : null;
    const text = `${board.active ? board.text : "黄色い光に入ると始まるよ"}${far === null ? "" : `（${far}m）`}`;
    byId("mission-title").textContent = title;
    byId("mission-text").textContent = text;
    // タッチの画面の1行は狭いので、「次の依頼：」は付けず、行き先で待機中と分かるようにする
    byId("mission-name").textContent = board.mission.title;
    byId("mission-next").textContent = board.active ? board.short : "黄色い光へ";
    byId("mission-far").textContent = far === null ? "" : `${far}m`;
    const seconds = Math.ceil(board.timeLeft);
    // 読み上げが繰り返されないよう、残り時間と距離は10きざみにし、変わったときだけ書き換える
    const tens = (n) => Math.ceil(n / 10) * 10;
    const rough = board.active ? `残りおよそ${tens(seconds)}秒。` : "";
    const spoken = `${title}。${rough}${board.active ? board.text : "黄色い光に入ると始まるよ"}${far === null ? "" : `（およそ${tens(far)}m）`}`;
    if (byId("mission-line").getAttribute("aria-label") !== spoken) byId("mission-line").setAttribute("aria-label", spoken);
    for (const [id, label] of [["timer", `残り ${seconds}秒`], ["timer-short", `${seconds}秒`]]) {
      byId(id).hidden = !board.active;
      byId(id).textContent = label;
      byId(id).classList.toggle("urgent", board.timeLeft < 10);
    }
    byId("money").textContent = `${board.money}円`;
  }
}
