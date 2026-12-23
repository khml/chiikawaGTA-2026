// ゲームの計算を一定の刻みで進め、描く速さと切り離す。
import type { Object3D, Quaternion, Vector3 } from "three";

export const TICK_SECONDS = 1 / 60;
// これより長く空いたら、タブを離れていたとみなす。1秒に4回しか描けない機器までは、遊びの速さを保つ
const AWAY_SECONDS = 0.25;
// 1刻みでこれより動いたら、歩いたのではなく別の場所へ移したとみなす。間を補うと、町を横切って見える
const JUMP_METERS = 3;

/** 描くたびにかかった秒数を受け取り、進める刻みの数を返す。余りは次へ持ち越す。most を超えた分は、追いつかずに捨てる。 */
export class Ticker {
  rest = 0;

  take(seconds: number, most = Infinity) {
    if (seconds > AWAY_SECONDS) {
      this.rest = 0;
      return 1;
    }
    this.rest += seconds;
    // 誤差で、1刻み分がたまったのに進まないのを防ぐ
    const count = Math.floor(this.rest / TICK_SECONDS + 1e-6);
    this.rest = Math.max(0, this.rest - count * TICK_SECONDS);
    return Math.min(count, most);
  }

  /** 次の刻みまで、どこまで来たか（0〜1）。 */
  get progress() {
    return this.rest / TICK_SECONDS;
  }
}

interface Placement { position: Vector3; quaternion: Quaternion }

/** 1つ前の刻みと今の刻みの間の姿を描く。描いた後は元へ戻すので、計算には響かない。 */
export class Between {
  before = new Map<Object3D, Placement>();
  after = new Map<Object3D, Placement>();

  /** 刻みを進める直前に呼ぶ。 */
  remember(objects: Iterable<Object3D>) {
    this.before.clear();
    for (const object of objects) this.before.set(object, poseOf(object));
  }

  /** 位置を直接変えたときや、時間だけを進めたときに、前の姿を忘れる。 */
  forget() {
    this.before.clear();
  }

  show(progress: number) {
    this.after.clear();
    for (const [object, { position, quaternion }] of this.before) {
      if (position.distanceTo(object.position) > JUMP_METERS) continue;
      const now = poseOf(object);
      this.after.set(object, now);
      object.position.lerpVectors(position, now.position, progress);
      object.quaternion.slerpQuaternions(quaternion, now.quaternion, progress);
    }
  }

  restore() {
    for (const [object, { position, quaternion }] of this.after) {
      object.position.copy(position);
      object.quaternion.copy(quaternion);
    }
  }
}

const poseOf = ({ position, quaternion }: Placement): Placement => ({ position: position.clone(), quaternion: quaternion.clone() });
