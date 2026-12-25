import { RESIDENT_VOICES, retryHint } from "./voices.ts";
import { popup } from "./touch-menu.js";

const byId = (id) => document.getElementById(id);
const TOAST_SECONDS = 3;

const ANNOUNCEMENTS = {
  started: (e) => `「${e.title}」スタート！`,
  stage: () => "受け取った！ 次は届け先へ",
  progress: (e) => e.text ?? `あと${e.left}つ！`,
  completed: (e) => `「${e.title}」成功！ +${e.earned}円${e.note ?? ""}`,
  together: () => "みんな集まれ！ いっしょに行こう",
  arrived: (e) => `${e.name}に着いたよ`,
  nightfall: () => "夜になったよ",
  daybreak: () => "朝になったよ",
  free: () => "自由行動！ みんな好きに歩くよ",
  cancelled: (e) => `「${e.title}」をやめたよ`,
  wrecked: () => "車がこわれた！",
  failed: (e) => `${e.text ?? "時間切れ…"} ${e.retry ?? retryHint(e.from)}`,
};

/** 住人の依頼では、始めと終わりの知らせに、その住人の一言を添える。 */
function messageFor(event) {
  const text = ANNOUNCEMENTS[event.type](event);
  const voice = RESIDENT_VOICES[event.from];
  // 一言は始めとお礼だけなので、時間切れには添えない
  if (!voice || event.type === "failed") return text;
  return `${text} ${voice.name}「${event.words ?? (event.type === "started" ? voice.ask : voice.thanks)}」`;
}

export class MissionHud {
  constructor() {
    this.toastLeft = 0;
    popup(byId("mission-line"), byId("mission-detail"));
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

  /** いま出ている知らせの文字。出ていなければ null。 */
  get shown() {
    return this.toastLeft > 0 ? byId("toast").textContent : null;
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

  /** asking は、いま話せる住人の名前。 */
  update(dt, board, player, asking) {
    this.tick(dt);

    const next = board.guide(asking);
    const quest = !board.active && next.from;
    const targets = board.active ? board.targets.filter((t) => !t.hidden) : [next.start];
    const distance = Math.min(...targets.map((t) => Math.hypot(t.x - player.x, t.z - player.z)));
    const from = next.lead ?? (quest ? `${RESIDENT_VOICES[quest].name}の依頼` : "次の依頼");
    const title = board.active ? board.mission.title : `${from}：${next.title}`;
    const hint = next.hint ?? (quest ? "「依頼をきく」で受けられるよ" : "黄色い光に入ると始まるよ");
    const far = targets.length ? Math.round(distance) : null;
    const text = `${board.active ? board.text : hint}${far === null ? "" : `（${far}m）`}`;
    byId("mission-title").textContent = title;
    byId("mission-text").textContent = text;
    // タッチの画面の1行は狭いので、「次の依頼：」は付けず、行き先で待機中と分かるようにする
    byId("mission-name").textContent = next.title;
    byId("mission-next").textContent = board.active ? board.short : next.brief ?? (quest ? "依頼をきく" : "黄色い光へ");
    byId("mission-far").textContent = far === null ? "" : `${far}m`;
    const timed = board.active && Number.isFinite(board.timeLeft);
    const seconds = Math.ceil(board.timeLeft);
    // 読み上げが繰り返されないよう、残り時間と距離は10きざみにし、変わったときだけ書き換える
    const tens = (n) => Math.ceil(n / 10) * 10;
    const rough = timed ? `残りおよそ${tens(seconds)}秒。` : "";
    const spoken = `${title}。${rough}${board.active ? board.text : hint}${far === null ? "" : `（およそ${tens(far)}m）`}`;
    if (byId("mission-line").getAttribute("aria-label") !== spoken) byId("mission-line").setAttribute("aria-label", spoken);
    for (const [id, label] of [["timer", `残り ${seconds}秒`], ["timer-short", `${seconds}秒`]]) {
      byId(id).hidden = !timed;
      byId(id).textContent = label;
      byId(id).classList.toggle("urgent", board.timeLeft < 10);
    }
    byId("money").textContent = `${board.money}円`;
  }
}
