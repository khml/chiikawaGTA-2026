// 描画に依存しないミッションの進み方。内容は各エリアの area.ts にある。
import type { Point } from "./movement.ts";
import type { Wallet } from "./notice-board.ts";
import { countDone } from "./notice-board.ts";
import type { Talent } from "./talents.ts";
import { groundAt } from "./terrain.ts";
import { tipOf } from "./talents.ts";

/** clue は、そばにある物の名前。宝さがしの手がかりになる。 */
export interface MissionPoint extends Point { heading?: number; kind?: string; hidden?: boolean; clue?: string }
/** 依頼を進める側から見た、操作中の子。 */
export interface Player extends Point {
  driving?: boolean; reach?: number; height?: number; talent?: Talent;
  /** 運転中の車に積める荷物の数。 */
  cargo?: number;
  /** バスのような乗り物に乗せてもらっている間は true。地面の印は、歩きの印も車の印も取れない。 */
  aboard?: boolean;
}
/** 依頼の進み方の知らせ。type は started、progress、stage、done、failed、completed、cancelled。 */
export interface MissionEvent {
  type: string; text?: string; title?: string; from?: string;
  left?: number; bonus?: number; note?: string; words?: string; earned?: number; gift?: string;
  [extra: string]: any;
}
/** 集めて回る以外の遊び。それぞれの遊びが、自分の見た目に渡す欄を足してよい。 */
export interface Play {
  targets: MissionPoint[];
  text?: string; short?: string; seconds?: number;
  action?: { label: string; use(...args: any[]): void } | null;
  update(dt: number, player: any): MissionEvent | null;
  timeUp?(): { bonus?: number; again?: boolean; text?: string } | null | undefined;
  [extra: string]: any;
}
export interface MissionStage {
  text: string; short: string; targets: MissionPoint[];
  kind?: string; radius?: number; onFoot?: boolean; noFly?: boolean; carry?: boolean;
  play?(targets: any, wallet?: any): any;
  /** 舟の上で進める段階。乗り物に乗っている間も、play を進める。 */
  afloat?: boolean;
}
export interface Mission {
  title: string; start: MissionPoint; reward: number; stages: MissionStage[];
  seconds?: number; from?: string; ask?: string; thanks?: string;
  exam?: boolean; night?: boolean; offshore?: boolean; spot?: boolean; cycled?: boolean;
  /** 遊びの画面から受ける依頼。順番にも住人にも入れず、開始の光もない。 */
  own?: boolean;
  unlock?: { title: string; times: number };
  /** true は住人の依頼のうち、暗い間だけ渡す物。 */
  nightOnly?: boolean;
  gift?: string; clears?: string[];
  /** 所要時間の目安（秒）。道のりから作った依頼が、economy.ts の表より正確な値を持つ。 */
  estimate?: number;
  /** true は制限時間を縮めず、余った時間の上乗せもしない。急がせないため。 */
  flat?: boolean;
  /** 払う直前に呼ぶ。false なら報酬を払わない。 */
  claim?(): boolean;
  /**
   * 住人が持ち場を離れている間は away で、start は住人のいる所になる。post は持ち場の開始の光。
   * 制限時間と報酬は post から始める前提で決めてあるので、離れて受けたら、そこへ着くまで時間を減らさない。
   */
  away?: boolean; post?: Point;
  /** 失敗の知らせに添える、受け直し方。黄色い光の無い依頼で使う。 */
  retry?: string;
}

const CAR_TARGET_RADIUS = 1.8;
const START_RADIUS = 1.5;
// 目印とこれより高さが違う所からは取れない。崖の下から、上の光を取らせない
const TARGET_RISE = 1.5;
// 持ち場の住人に話しかけられる所なら、いつもの持ち場で受けたのと同じ
const POST_REACH = 3;
/** 持ち場へ向かう時間を見積もる速さ。歩いても間に合う遅さにする。 */
export const GRACE_SPEED = 2;
export const SECONDS_BONUS = 2;
// 2周目からは制限時間を縮める。これより縮めると、道なりに走って間に合わなくなる
const TIGHTEN = 0.9;
const MIN_TIME_SCALE = 0.7;

const within = (a: Point, b: Point, radius: number) => Math.hypot(a.x - b.x, a.z - b.z) < radius
  && Math.abs(groundAt(a.x, a.z) - groundAt(b.x, b.z)) < TARGET_RISE;

/**
 * エリアごとの依頼。stage に play を書くと、集めて回る以外の遊びを、そのエリアの中だけで足せる。
 * play(targets) は始まるたびに呼ばれ、次を持つ物を返す。
 *   targets            地図と光で示す場所（hidden: true の場所は、物だけを置いて案内しない）
 *   text               省くと stage.text
 *   short              1行の案内用の短い文。省くと stage.short
 *   update(dt, player) null か、{ type: "progress", text }、{ type: "done", bonus }
 *                      { type: "failed", text } を返すと、時間が残っていても失敗になる（text は理由）
 *   action             ジャンプのボタンの役目を替える { label, use() }。省くとジャンプのまま
 *   seconds            依頼の seconds の代わりにする制限時間。周が進んでも縮めない
 * exam: true の依頼の play には、2つ目にお財布も渡る。done に note を付けると、成功の知らせに添える。
 *   timeUp()           省くと失敗。{ bonus } を返すと、時間切れでも成功になる。
 *                      { again: true, text } を返すと、同じ段階を、時間を戻してやり直す
 *
 * night: true の依頼は、ひと晩に1度だけ、暗くなると先に案内する。
 * from を持つ依頼は住人から受けるもので、エリアの順番に入れず、accept したときだけ始まる。
 * 開始の光は目印で、入っただけでは始めない（話すだけの人がうっかり始めないようにするため）。
 * spot: true の依頼は場所で受けるもので、順番に入れず、begin で受けたときだけ始まる。
 * 同じ住人の依頼は、書いた順に入れ替わる。ask と thanks を書くと、住人の一言をその依頼の言葉に替える。
 * seconds を省くと時間制限がない。
 * unlock: { title, times } の依頼は、その題の依頼を times 回終えるまで渡さず、代わりにその題の依頼を渡す。
 * gift は、終えたときに渡す家具の id。clears は、受けている間、町の車を減らすエリアの id。
 * cycled: true は前からエリアの依頼だったもので、制限時間を縮める周の数に入れる。
 */
export class MissionBoard {
  wallet: Wallet;
  missions: Mission[];
  /** 場所で受ける依頼。 */
  spot: Mission | undefined;
  /** 遊びの画面から受ける依頼。 */
  own: Mission[];
  /** 住人ごとの依頼と、いま渡す番。 */
  offers = new Map<string, { list: Mission[]; turn: number }>();
  /** 1周の依頼の数。 */
  cycle: number;
  done = 0;
  finished = new Map<string, number>();
  nightMission: Mission | undefined;
  index = 0;
  /** 順番にも住人にも属さず、外の遊びが始める依頼。途中からの再開で探せるように持つ。 */
  extras: Mission[] = [];
  round = 0;
  dark = false;
  nightDone = false;
  active: boolean;
  current: Mission | null;
  /** 夜に、順番より先に案内する依頼。 */
  special: Mission | undefined;
  requested: Mission | null | undefined;
  play: Play | null;
  remaining: MissionPoint[];
  timeLeft: number;
  /** 持ち場へ向かう間の残り。0 になるまで制限時間は減らない。 */
  grace = 0;
  /** 開始の光に入ったら始める。 */
  armed: boolean;
  stageIndex: number;
  talent: Talent | undefined;

  /** wallet はお財布。エリアごとの依頼で、同じお金を分け合う。 */
  constructor(missions: Mission[], wallet: Wallet = { money: 0 }) {
    this.wallet = wallet;
    this.missions = missions.filter(({ night, from, spot, own }) => !night && !from && !spot && !own);
    this.own = missions.filter(({ own }) => own);
    this.spot = missions.find(({ spot }) => spot);
    for (const mission of missions.filter(({ from }) => from)) {
      if (!this.offers.has(mission.from)) this.offers.set(mission.from, { list: [], turn: 0 });
      this.offers.get(mission.from).list.push(mission);
    }
    this.cycle = missions.filter(({ night, from, cycled, spot, own }) => !night && !spot && !own && (!from || cycled)).length;
    this.nightMission = missions.find(({ night }) => night);
    this.wait();
  }

  get money() {
    return this.wallet.money;
  }

  set money(money: number) {
    this.wallet.money = money;
  }

  get mission(): Mission {
    return this.current ?? this.special ?? this.missions[this.index];
  }

  /** その題の依頼を終えた回数。保存した記録があれば、開き直す前の分も数える。 */
  timesOf(title: string): number {
    return Math.max(this.finished.get(title) ?? 0, this.wallet.done?.[title] ?? 0);
  }

  /** 住人がいま渡せる依頼。 */
  get quests() {
    return [...this.offers.values()].flatMap(({ list, turn }) => {
      const next = list[turn].nightOnly && !this.dark ? list.find(({ nightOnly }) => !nightOnly) : list[turn];
      if (!next) return [];
      const { unlock } = next;
      return unlock && this.timesOf(unlock.title) < unlock.times ? list.find(({ title }) => title === unlock.title) : next;
    });
  }

  /** その住人がいま渡せる依頼。無ければ undefined。 */
  questOf(from: string | null | undefined) {
    return this.quests.find((quest) => quest.from === from);
  }

  /** 待機中に案内する依頼。話せる住人（asking）がいる間だけ、その住人の依頼に替える。 */
  guide(asking?: string | null) {
    return (!this.active && this.questOf(asking)) || this.mission;
  }

  /** 住人の依頼を受ける。始まるのは次の update。 */
  accept(from: string) {
    if (!this.active) this.requested = this.questOf(from);
  }

  /** 場所の依頼を受ける。始まるのは次の update。 */
  begin() {
    if (!this.active) this.requested = this.spot;
  }

  /** 掲示板で選んだ依頼を、順番を飛ばして次に始められるようにする。始めるのは、いつもの光や会話。 */
  choose(mission: Mission) {
    if (this.active || mission.spot || mission.own) return;
    const next = this.mission;
    if (mission.from) {
      const offer = this.offers.get(mission.from);
      offer.turn = offer.list.indexOf(mission);
    } else if (mission.night) {
      if (this.dark && !this.nightDone) this.special = mission;
    } else {
      this.index = this.missions.indexOf(mission);
      this.special = undefined;
    }
    // 開始の光の上で選んでも、その場では始めない
    if (this.mission !== next) this.armed = false;
  }

  /** 受けている依頼を、報酬なしでやめる。 */
  cancel() {
    if (!this.active) return null;
    const { title } = this.mission;
    this.wait();
    return { type: "cancelled", title };
  }

  get stage() {
    return this.active ? this.mission.stages[this.stageIndex] : null;
  }

  get seconds() {
    const { title, from, cycled, flat, seconds = Infinity } = this.mission;
    // 縮めるのは遊び始めてからの周だけ。保存した回数で縮めると、開き直すたびに厳しいまま始まる
    const round = from && !cycled ? this.finished.get(title) ?? 0 : this.round;
    return this.special || flat ? seconds : seconds * Math.max(MIN_TIME_SCALE, TIGHTEN ** round);
  }

  /** 次に向かう場所。待機中は開始地点。 */
  get targets(): MissionPoint[] {
    if (!this.active) return [this.mission, ...this.quests].map(({ start }) => start);
    return this.play ? this.play.targets : this.remaining;
  }

  get text() {
    return this.play?.text ?? this.stage?.text;
  }

  /** 1行の案内に出す、次にすること。短い文が無い依頼は、元の文を略して出す。 */
  get short() {
    return this.play?.short ?? this.stage?.short ?? this.text;
  }

  /** 受けている依頼は、途中で朝や夜になっても続ける。 */
  setNight(dark: boolean) {
    if (dark === this.dark) return;
    this.dark = dark;
    if (!dark) this.nightDone = false;
    // 暗くなったら、順番を待たずに夜だけの依頼を渡す
    else for (const offer of this.offers.values()) {
      const nightly = offer.list.findIndex(({ nightOnly }) => nightOnly);
      if (nightly >= 0) offer.turn = nightly;
    }
    if (!this.active) this.wait();
  }

  wait() {
    this.special = this.dark && !this.nightDone ? this.nightMission : undefined;
    this.active = false;
    this.current = null;
    this.requested = null;
    this.play = null;
    this.remaining = [];
    this.timeLeft = 0;
    this.grace = 0;
    // 失敗した場所が開始地点の上でも、すぐに再開しないよう、一度離れるまで待つ
    this.armed = false;
  }

  enterStage(index: number) {
    this.stageIndex = index;
    const { targets, play } = this.mission.stages[index];
    this.remaining = [...targets];
    // 2つ目の引数に乱数を受ける遊びがあるので、お財布は検定にだけ渡す
    this.play = (this.mission.exam ? play?.(targets, this.wallet) : play?.(targets)) ?? null;
  }

  /** 進行に変化があれば、その内容を返す。 */
  update(dt: number, player: Player): MissionEvent | null {
    // 終わりの知らせは時間切れからも出るので、終えた子の得意なことを覚えておく
    this.talent = player.talent;
    if (!this.active) {
      let next = this.requested;
      if (!next) {
        if (player.aboard) return null;
        const inside = within(player, this.mission.start, START_RADIUS);
        if (!inside) this.armed = true;
        if (!inside || !this.armed) return null;
        next = this.mission;
      }
      this.requested = null;
      this.current = next;
      this.active = true;
      this.timeLeft = this.seconds;
      if (next.away && !within(player, next.post, POST_REACH)) this.grace = Math.hypot(player.x - next.post.x, player.z - next.post.z) / GRACE_SPEED;
      this.enterStage(0);
      if (this.play?.seconds) this.timeLeft = this.play.seconds;
      return { type: "started", title: next.title, from: next.from, words: next.ask };
    }

    if (this.grace > 0) this.grace = within(player, this.mission.post, POST_REACH) ? 0 : this.grace - dt;
    else this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      const result = this.play?.timeUp?.();
      this.timeLeft = 0;
      if (result?.again) {
        this.timeLeft = this.seconds;
        this.enterStage(this.stageIndex);
        return { type: "progress", text: result.text };
      }
      if (result) return this.finishStage(result.bonus);
      const { title, from, retry } = this.mission;
      this.wait();
      return { type: "failed", title, from, retry };
    }

    // 時間切れは上で扱うので、乗っている間も残り時間は減る
    if (player.aboard && !this.stage.afloat) return null;
    const { stage } = this;
    if (this.play) {
      const event = this.play.update(dt, player);
      if (event?.type === "done") return this.finishStage(event.bonus, event.note);
      if (event?.type !== "failed") return event;
      const { title, from } = this.mission;
      this.wait();
      return { ...event, title, from };
    }
    if (stage.onFoot && player.driving) return null;
    const reach = stage.onFoot ? player.reach ?? 0 : 0;
    const reached = this.remaining.find((t) => within(player, t, (stage.radius ?? CAR_TARGET_RADIUS) + reach));
    if (!reached) return null;
    this.remaining = this.remaining.filter((t) => t !== reached);
    const mate = stage.kind === "weed" && this.pullFrom(reached, player.talent?.pull);
    if (mate) this.remaining = this.remaining.filter((t) => t !== mate);
    if (this.remaining.length) {
      const progress = { type: "progress", left: this.remaining.length };
      return mate ? { ...progress, text: `2本まとめて！ あと${progress.left}本` } : progress;
    }
    return this.finishStage();
  }

  /** 抜いた草のまわりで、いっしょに抜ける1本。 */
  pullFrom(picked: Point, reach = 0) {
    const gap = (t: Point) => Math.hypot(t.x - picked.x, t.z - picked.z);
    return this.remaining.filter((t) => gap(t) <= reach).sort((a, b) => gap(a) - gap(b))[0];
  }

  finishStage(bonus = 0, note?: string): MissionEvent {
    if (this.stageIndex + 1 < this.mission.stages.length) {
      this.enterStage(this.stageIndex + 1);
      return { type: "stage" };
    }

    const { title, reward, from, cycled, thanks, gift, spot, own, flat } = this.mission;
    const spare = !flat && Number.isFinite(this.timeLeft) ? Math.floor(this.timeLeft) : 0;
    const base = reward + spare * SECONDS_BONUS + bonus;
    const tip = from ? tipOf(this.talent, base) : 0;
    const earned = this.mission.claim?.() === false ? 0 : base + tip;
    this.money += earned;
    countDone(this.wallet, title, this.timesOf(title) + 1);
    this.finished.set(title, (this.finished.get(title) ?? 0) + 1);
    const offer = this.offers.get(from);
    if (offer) offer.turn = (offer.list.indexOf(this.mission) + 1) % offer.list.length;
    else if (this.special === this.mission) this.nightDone = true;
    else if (!spot && !own) this.index = (this.index + 1) % this.missions.length;
    if (cycled || (!from && !spot && !own && !this.special)) this.round = Math.floor(++this.done / this.cycle);
    this.wait();
    return { type: "completed", title, earned, from, words: thanks, gift, note: tip ? `${note ?? ""}（話し上手で${tip}円増し）` : note };
  }
}
