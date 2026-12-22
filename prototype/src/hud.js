import { RESIDENT_VOICES } from "./voices.js";

const byId = (id) => document.getElementById(id);
// 住人の依頼の光にこれだけ近づくと、エリアの依頼の代わりにその依頼を案内する
const QUEST_HINT = 7;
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
  failed: () => "時間切れ… 黄色い光に入り直すと再挑戦できるよ",
};

/** 住人の依頼では、始めと終わりの知らせに、その住人の一言を添える。 */
function messageFor(event) {
  const text = ANNOUNCEMENTS[event.type](event);
  const voice = RESIDENT_VOICES[event.from];
  if (!voice) return text;
  return `${text} ${voice.name}「${event.type === "started" ? voice.ask : voice.thanks}」`;
}

export class MissionHud {
  constructor() {
    this.toastLeft = 0;
  }

  announce(event) {
    byId("toast").textContent = messageFor(event);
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

    const far = (t) => Math.hypot(t.x - player.x, t.z - player.z);
    const quest = board.active ? null : board.quests.find(({ start }) => far(start) < QUEST_HINT);
    const next = quest ?? board.mission;
    const targets = board.active ? board.targets.filter((t) => !t.hidden) : [next.start];
    const distance = Math.min(...targets.map(far));
    const from = quest ? `${RESIDENT_VOICES[quest.from].name}の依頼` : "次の依頼";
    byId("mission-title").textContent = board.active ? board.mission.title : `${from}：${next.title}`;
    byId("mission-text").textContent =
      `${board.active ? board.text : "黄色い光に入ると始まるよ"}${targets.length ? `（${Math.round(distance)}m）` : ""}`;
    byId("timer").hidden = !board.active || !Number.isFinite(board.timeLeft);
    byId("timer").textContent = `残り ${Math.ceil(board.timeLeft)}秒`;
    byId("timer").classList.toggle("urgent", board.timeLeft < 10);
    byId("money").textContent = `${board.money}円`;
  }
}
