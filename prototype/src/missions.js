// 描画に依存しないミッションの進み方。内容は各エリアの area.js にある。

const CAR_TARGET_RADIUS = 1.8;
const START_RADIUS = 1.5;
const SECONDS_BONUS = 2;
// 2周目からは制限時間を縮める。これより縮めると、道なりに走って間に合わなくなる
const TIGHTEN = 0.9;
const MIN_TIME_SCALE = 0.7;

const within = (a, b, radius) => Math.hypot(a.x - b.x, a.z - b.z) < radius;

export class MissionBoard {
  constructor(missions) {
    this.missions = missions;
    this.index = 0;
    this.round = 0;
    this.money = 0;
    this.wait();
  }

  get mission() {
    return this.missions[this.index];
  }

  get stage() {
    return this.active ? this.mission.stages[this.stageIndex] : null;
  }

  get seconds() {
    return this.mission.seconds * Math.max(MIN_TIME_SCALE, TIGHTEN ** this.round);
  }

  /** 次に向かう場所。待機中は開始地点。 */
  get targets() {
    return this.active ? this.remaining : [this.mission.start];
  }

  wait() {
    this.active = false;
    this.remaining = [];
    this.timeLeft = 0;
    // 失敗した場所が開始地点の上でも、すぐに再開しないよう、一度離れるまで待つ
    this.armed = false;
  }

  enterStage(index) {
    this.stageIndex = index;
    this.remaining = [...this.mission.stages[index].targets];
  }

  /** 進行に変化があれば、その内容を返す。 */
  update(dt, player) {
    if (!this.active) {
      const inside = within(player, this.mission.start, START_RADIUS);
      if (!inside) this.armed = true;
      if (!inside || !this.armed) return null;
      this.active = true;
      this.timeLeft = this.seconds;
      this.enterStage(0);
      return { type: "started", title: this.mission.title };
    }

    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      const { title } = this.mission;
      this.wait();
      return { type: "failed", title };
    }

    const { stage } = this;
    if (stage.onFoot && player.driving) return null;
    const reached = this.remaining.find((t) => within(player, t, stage.radius ?? CAR_TARGET_RADIUS));
    if (!reached) return null;
    this.remaining = this.remaining.filter((t) => t !== reached);
    if (this.remaining.length) return { type: "progress", left: this.remaining.length };
    if (this.stageIndex + 1 < this.mission.stages.length) {
      this.enterStage(this.stageIndex + 1);
      return { type: "stage" };
    }

    const { title, reward } = this.mission;
    const earned = reward + Math.floor(this.timeLeft) * SECONDS_BONUS;
    this.money += earned;
    this.index = (this.index + 1) % this.missions.length;
    if (this.index === 0) this.round++;
    this.wait();
    return { type: "completed", title, earned };
  }
}
