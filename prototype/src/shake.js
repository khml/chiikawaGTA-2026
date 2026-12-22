// 強くぶつかった手応えの、画面の揺れ。描画は扱わず、毎コマのカメラのずれを返す。
import { damageFor } from "./damage.js";
import { hitStrength } from "./impact-sounds.js";
import { SHAKE_REACH, SHAKE_SECONDS } from "./tuning.js";

export { SHAKE_REACH, SHAKE_SECONDS };

const STILL = { x: 0, y: 0 };

export class Shake {
  /** reducedMotion は、揺れを減らす設定の機器なら true を返す。 */
  constructor(reducedMotion = () => false) {
    this.reducedMotion = reducedMotion;
    this.strength = 0;
    this.left = 0;
  }

  /** hits は collideCar のこのコマの衝突。車が傷む衝突だけを、音と同じ強さで揺らす。 */
  hit(hits) {
    const strength = Math.max(0, ...hits.filter((h) => damageFor(h) > 0).map(hitStrength));
    if (strength <= (this.strength * this.left) / SHAKE_SECONDS) return;
    this.strength = strength;
    this.left = SHAKE_SECONDS;
  }

  /** blocked はお店や一覧を開いている間。開く前の揺れは、閉じたあとに持ち越さない。 */
  update(dt, blocked = false) {
    if (blocked || this.reducedMotion()) this.left = 0;
    else this.left = Math.max(0, this.left - dt);
    if (!this.left) return STILL;
    const reach = (SHAKE_REACH * this.strength * this.left) / SHAKE_SECONDS;
    const t = SHAKE_SECONDS - this.left;
    return { x: reach * Math.sin(t * 75), y: reach * 0.7 * Math.sin(t * 97) };
  }
}
