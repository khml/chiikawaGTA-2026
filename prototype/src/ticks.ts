// ゲームの計算を一定の刻みで進め、描く速さと切り離す。
import type { Object3D, Quaternion, Vector3 } from "three";

export const TICK_SECONDS = 1 / 60;
/**
 * 計算の遅い機器で使う刻み。1秒に60回の計算では、1コマに何回も計算することになり、そのせいで次のコマがさらに遅れる。
 * これより長くすると、車が1刻みで進む距離が、町の物の大きさに近づく。
 */
export const COARSE_TICK_SECONDS = 1 / 30;
/**
 * 粗い刻みでは壊れる動きを、いつもの刻みの長さに分けて進める。車は急な坂で横転し、そりはジャンプ台を飛び越えてしまう。
 * step には、分けた1回の長さと、それを含む残りの長さを渡す。
 */
export function finely(dt: number, step: (part: number, left: number) => void) {
  const parts = Math.max(1, Math.round(dt / TICK_SECONDS));
  for (let i = parts; i > 0; i--) step(dt / parts, (dt * i) / parts);
}

// 1コマに進める刻みの上限（1/60秒の刻みで数える）。1秒に15回描ければ、遊びの速さは変わらない。それより遅い機器では、遊びがゆっくりになる。
// 遅れた分をすべて追うと、計算で次のコマがさらに遅れ、車が何メートルも飛んで見える。
// 長く空いたときだけ追うのをやめると、その境目を行き来して、飛ぶコマと止まるコマが交互に出る
const MOST_TICKS = 4;
// 1刻みでこれより動いたら、歩いたのではなく別の場所へ移したとみなす。間を補うと、町を横切って見える
const JUMP_METERS = 3;

/** 描くたびにかかった秒数を受け取り、進める刻みの数を返す。余りは次へ持ち越す。most（1/60秒の刻みで数える）を超えた分は、追いつかずに捨てる。 */
export class Ticker {
  rest = 0;
  /** 1刻みの長さ。途中で替えてよい。 */
  seconds = TICK_SECONDS;

  take(seconds: number, most = MOST_TICKS) {
    const passed = this.rest + seconds;
    // 誤差で、1刻み分がたまったのに進まないのを防ぐ
    const count = Math.floor(passed / this.seconds + 1e-6);
    const limit = Math.max(1, Math.floor((Math.min(most, MOST_TICKS) * TICK_SECONDS) / this.seconds + 1e-6));
    // 余りはそのままにする。変えると、上限で進むコマどうしでも、描かれる動きの幅がそろわない
    if (count > limit) return limit;
    this.rest = Math.max(0, passed - count * this.seconds);
    return count;
  }

  /** 次の刻みまで、どこまで来たか（0〜1）。 */
  get progress() {
    return Math.min(1, this.rest / this.seconds);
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
