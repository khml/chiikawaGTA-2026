const byId = (id) => document.getElementById(id);
const TOAST_SECONDS = 3;

const ANNOUNCEMENTS = {
  started: (e) => `「${e.title}」スタート！`,
  stage: () => "受け取った！ 次は届け先へ",
  progress: (e) => `あと${e.left}つ！`,
  completed: (e) => `「${e.title}」成功！ +${e.earned}円`,
  together: () => "みんな集まれ！ いっしょに行こう",
  free: () => "自由行動！ みんな好きに歩くよ",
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

  update(dt, board, player) {
    this.toastLeft -= dt;
    byId("toast").hidden = this.toastLeft <= 0;

    const distance = Math.min(...board.targets.map((t) => Math.hypot(t.x - player.x, t.z - player.z)));
    byId("mission-title").textContent = board.active ? board.mission.title : `次の依頼：${board.mission.title}`;
    byId("mission-text").textContent =
      `${board.active ? board.stage.text : "黄色い光に入ると始まるよ"}（${Math.round(distance)}m）`;
    byId("timer").hidden = !board.active;
    byId("timer").textContent = `残り ${Math.ceil(board.timeLeft)}秒`;
    byId("timer").classList.toggle("urgent", board.timeLeft < 10);
    byId("money").textContent = `${board.money}円`;
  }
}
