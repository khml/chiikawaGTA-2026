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
    byId("mission-title").textContent = board.active ? board.mission.title : `次の依頼：${board.mission.title}`;
    byId("mission-text").textContent =
      `${board.active ? board.text : "黄色い光に入ると始まるよ"}${targets.length ? `（${Math.round(distance)}m）` : ""}`;
    byId("timer").hidden = !board.active;
    byId("timer").textContent = `残り ${Math.ceil(board.timeLeft)}秒`;
    byId("timer").classList.toggle("urgent", board.timeLeft < 10);
    byId("money").textContent = `${board.money}円`;
  }
}
