// 大通りのタイムトライアル。東の端で折り返して往復する。描画と保存に依存せず、最高記録は features/boulevard.js が受け持つ。
import type { Mission, Play, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";

/** 道の幅いっぱいのどこを通っても、印を取れる半径。 */
export const MARK_RADIUS = 5.5;

export interface TimeTrial extends Play {
  /** 受けてから使った秒数。 */
  elapsed: number;
  /** 走りきったときだけ入る。 */
  time: number | null;
  /** これまでの最高記録の秒数。成功の知らせで比べる。 */
  best: number | null;
}

const seconds = (time: number) => `${time.toFixed(1)}秒`;

/** marks を順に通る。車に乗っている間だけ印が進み、時間は歩いている間も進む。 */
export function timeTrial(marks: Point[]): TimeTrial {
  let passed = 0;
  let driving = false;
  return {
    elapsed: 0,
    time: null,
    best: null,
    get targets() {
      return [marks[passed]];
    },
    get text() {
      return driving ? `大通りを走ろう 印${passed + 1}/${marks.length}` : "車に乗ろう";
    },
    get short() {
      return driving ? `印${passed + 1}/${marks.length}` : "車に乗る";
    },
    update(dt: number, player: Player) {
      this.elapsed += dt;
      driving = player.driving;
      const mark = marks[passed];
      if (!driving || Math.hypot(player.x - mark.x, player.z - mark.z) >= MARK_RADIUS) return null;
      if (passed + 1 === marks.length) {
        this.time = this.elapsed;
        const record = this.best === null ? "" : this.time < this.best ? "・新記録！" : `・最高記録${seconds(this.best)}`;
        return { type: "done", note: `（タイム${seconds(this.time)}${record}）` };
      }
      passed++;
      return { type: "progress", text: passed === 2 ? "折り返し！" : `印を通った！ あと${marks.length - passed}こ` };
    },
  };
}

export const TIME_TRIAL: Mission = {
  // 始まりは歩道に置く。道の上だと、通りかかっただけで始まる
  title: "大通りタイムトライアル", start: { x: -33, z: -51.6 }, seconds: 60, reward: 170,
  stages: [{
    text: "車で大通りを東の端まで走って、戻ってこよう", short: "大通りを往復", noFly: true,
    targets: [{ x: 10, z: -46 }, { x: 38, z: -46 }, { x: 10, z: -46 }, { x: -32, z: -46 }],
    play: timeTrial,
  }],
};
