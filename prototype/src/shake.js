// 強くぶつかった手応えの、画面の揺れ。描画は扱わず、毎コマのカメラのずれを返す。
import { damageFor } from "./damage.js";

export const SHAKE_SECONDS = 0.25;
export const SHAKE_REACH = 0.12;
// 最高速の正面衝突で受ける傷み。これを一番強い揺れにする
const FULL_DAMAGE = 25;
const STILL = { x: 0, y: 0 };

export class Shake {
  /** reducedMotion は、揺れを減らす設定の機器なら true を返す。 */
  constructor(reducedMotion = () => false) {
    this.reducedMotion = reducedMotion;
    this.strength = 0;
    this.left = 0;
  }

  /** hits は collideCar のこのコマの衝突、limit はぶつけた側の最高速。 */
  hit(hits, limit = Infinity) {
    const damage = Math.max(0, ...hits.map((h) => damageFor({ ...h, impact: Math.min(h.impact, limit) })));
    const strength = Math.min(1, damage / FULL_DAMAGE);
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
